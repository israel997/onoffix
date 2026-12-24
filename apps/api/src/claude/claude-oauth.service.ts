import { createHash, randomBytes } from 'crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';

const CODE_TTL_MS = 10 * 60 * 1000;
const ACCESS_TTL_S = 60 * 60;
const REFRESH_TTL_MS = 60 * 24 * 60 * 60 * 1000;
const LAST_USED_THROTTLE_MS = 5 * 60 * 1000;

// Seuls les assistants IA connus peuvent recevoir un code : Claude (claude.ai /
// claude.com), ChatGPT (chatgpt.com) et les callbacks en boucle locale (Claude Code,
// Codex). Une autre URL de retour est refusée dès l'enregistrement du client.
const ALLOWED_REDIRECTS = new Set([
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
  'https://chatgpt.com/connector_platform_oauth_redirect',
]);
// ChatGPT retombe sur une URL propre à chaque connecteur si l'émetteur (iss) n'est
// pas vérifiable ; on l'accepte aussi, préfixe exact.
const ALLOWED_REDIRECT_PREFIXES = ['https://chatgpt.com/connector/oauth/'];

/** Nom lisible de l'assistant, d'après son URL de retour puis son nom déclaré. */
export function assistantName(client: { clientName: string | null; redirectUris: string[] }) {
  const uris = client.redirectUris.join(' ');
  const name = (client.clientName ?? '').toLowerCase();
  if (uris.includes('chatgpt.com')) return 'ChatGPT';
  if (uris.includes('claude.ai') || uris.includes('claude.com')) return 'Claude';
  if (name.includes('codex')) return 'Codex';
  if (name.includes('claude')) return 'Claude Code';
  if (name.includes('chatgpt') || name.includes('openai')) return 'ChatGPT';
  return client.clientName?.slice(0, 40) || 'AI assistant';
}

export const SCOPE = 'ooffix';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function newToken(prefix: string): string {
  return `${prefix}_${randomBytes(32).toString('base64url')}`;
}

/** Erreur au format OAuth (RFC 6749 §5.2) : `{ error, error_description }` en 400. */
export function oauthError(error: string, description: string): BadRequestException {
  return new BadRequestException({ error, error_description: description });
}

export function isAllowedRedirectUri(uri: string): boolean {
  if (ALLOWED_REDIRECTS.has(uri)) return true;
  if (ALLOWED_REDIRECT_PREFIXES.some((p) => uri.startsWith(p) && uri.length > p.length)) {
    return true;
  }
  const extra = (process.env.CLAUDE_EXTRA_REDIRECT_URIS ?? '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (extra.includes(uri)) return true;
  try {
    const url = new URL(uri);
    return (
      url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export interface McpPrincipal {
  user: AuthenticatedUser;
  connectionId: string;
  /** « Claude », « ChatGPT », « Codex »… : affiché sur les tâches créées. */
  assistant: string;
}

@Injectable()
export class ClaudeOAuthService {
  constructor(private readonly prisma: PrismaService) {}

  // --- Dynamic Client Registration (RFC 7591) ------------------------------------

  async registerClient(body: Record<string, unknown>) {
    const redirectUris = Array.isArray(body.redirect_uris)
      ? body.redirect_uris.filter((u): u is string => typeof u === 'string')
      : [];
    if (redirectUris.length === 0) {
      throw oauthError('invalid_redirect_uri', 'redirect_uris is required');
    }
    const refused = redirectUris.find((u) => !isAllowedRedirectUri(u));
    if (refused) {
      throw oauthError('invalid_redirect_uri', `Redirect URI not allowed: ${refused}`);
    }
    const clientName = typeof body.client_name === 'string' ? body.client_name.slice(0, 100) : null;

    const client = await this.prisma.oAuthClient.create({
      data: { clientName, redirectUris },
    });
    return {
      client_id: client.id,
      client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
      client_name: clientName ?? undefined,
      redirect_uris: redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
  }

  /** Vérifie le client et son URL de retour avant d'afficher la page d'autorisation. */
  async describeClient(clientId: string, redirectUri: string) {
    const client = await this.prisma.oAuthClient.findUnique({ where: { id: clientId } });
    if (!client || !client.redirectUris.includes(redirectUri)) {
      throw new BadRequestException('Unknown application or redirect URL');
    }
    return { clientName: assistantName(client) };
  }

  // --- Autorisation -----------------------------------------------------------------

  async decide(
    currentUser: AuthenticatedUser,
    issuer: string,
    input: {
      clientId: string;
      redirectUri: string;
      state?: string;
      codeChallenge?: string;
      codeChallengeMethod?: string;
      scope?: string;
      resource?: string;
      organisationId?: string;
      approve: boolean;
    },
  ) {
    await this.describeClient(input.clientId, input.redirectUri);
    const target = new URL(input.redirectUri);
    if (input.state) target.searchParams.set('state', input.state);
    // RFC 9207 : l'émetteur dans la réponse (ChatGPT le vérifie, Claude l'ignore).
    target.searchParams.set('iss', issuer);

    if (!input.approve) {
      target.searchParams.set('error', 'access_denied');
      return { redirectUrl: target.toString() };
    }

    if (!input.codeChallenge || input.codeChallengeMethod !== 'S256') {
      throw new BadRequestException('PKCE (S256) is required');
    }

    // La connexion couvre toutes les organisations du compte (les outils retrouvent
    // l'adhésion de chaque Space ou tâche) ; l'adhésion stockée sert d'organisation
    // par défaut, pour les tâches personnelles.
    const organisationId = input.organisationId ?? currentUser.organisationId;
    const membership = await this.prisma.user.findUnique({
      where: { accountId_organisationId: { accountId: currentUser.accountId, organisationId } },
      select: { id: true },
    });
    if (!membership) throw new BadRequestException('You are not a member of this organisation');

    const code = newToken('ooc');
    await this.prisma.oAuthAuthorizationCode.create({
      data: {
        codeHash: sha256(code),
        clientId: input.clientId,
        userId: membership.id,
        redirectUri: input.redirectUri,
        codeChallenge: input.codeChallenge,
        scope: input.scope ?? SCOPE,
        resource: input.resource,
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    });
    target.searchParams.set('code', code);
    return { redirectUrl: target.toString() };
  }

  // --- Endpoint token -----------------------------------------------------------------

  async token(body: Record<string, unknown>) {
    const str = (key: string) => (typeof body[key] === 'string' ? body[key] : undefined);
    const grantType = str('grant_type');
    if (grantType === 'authorization_code') {
      return this.exchangeCode(
        str('code'),
        str('redirect_uri'),
        str('client_id'),
        str('code_verifier'),
      );
    }
    if (grantType === 'refresh_token') {
      return this.refresh(str('refresh_token'), str('client_id'));
    }
    throw oauthError('unsupported_grant_type', 'Unsupported grant_type');
  }

  private async exchangeCode(
    code?: string,
    redirectUri?: string,
    clientId?: string,
    verifier?: string,
  ) {
    if (!code || !redirectUri || !clientId || !verifier) {
      throw oauthError(
        'invalid_request',
        'code, redirect_uri, client_id and code_verifier are required',
      );
    }
    const record = await this.prisma.oAuthAuthorizationCode.findUnique({
      where: { codeHash: sha256(code) },
    });
    if (
      !record ||
      record.usedAt ||
      record.expiresAt < new Date() ||
      record.clientId !== clientId ||
      record.redirectUri !== redirectUri
    ) {
      throw oauthError('invalid_grant', 'Invalid or expired authorization code');
    }
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    if (challenge !== record.codeChallenge) {
      throw oauthError('invalid_grant', 'PKCE verification failed');
    }

    // Usage unique, même en cas de requêtes concurrentes.
    const consumed = await this.prisma.oAuthAuthorizationCode.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (consumed.count === 0) throw oauthError('invalid_grant', 'Authorization code already used');

    const tokens = this.issueTokens();
    await this.prisma.claudeConnection.create({
      data: {
        clientId,
        userId: record.userId,
        accessTokenHash: sha256(tokens.access_token),
        refreshTokenHash: sha256(tokens.refresh_token),
        accessExpiresAt: tokens.accessExpiresAt,
        refreshExpiresAt: tokens.refreshExpiresAt,
      },
    });
    return tokens.response;
  }

  private async refresh(refreshToken?: string, clientId?: string) {
    if (!refreshToken) throw oauthError('invalid_request', 'refresh_token is required');
    const connection = await this.prisma.claudeConnection.findUnique({
      where: { refreshTokenHash: sha256(refreshToken) },
    });
    if (
      !connection ||
      connection.revokedAt ||
      connection.refreshExpiresAt < new Date() ||
      (clientId && connection.clientId !== clientId)
    ) {
      throw oauthError('invalid_grant', 'Invalid or expired refresh token');
    }
    // Rotation : l'ancien refresh token ne marche plus après usage.
    const tokens = this.issueTokens();
    await this.prisma.claudeConnection.update({
      where: { id: connection.id },
      data: {
        accessTokenHash: sha256(tokens.access_token),
        refreshTokenHash: sha256(tokens.refresh_token),
        accessExpiresAt: tokens.accessExpiresAt,
        refreshExpiresAt: tokens.refreshExpiresAt,
      },
    });
    return tokens.response;
  }

  private issueTokens() {
    const access_token = newToken('ooa');
    const refresh_token = newToken('oor');
    return {
      access_token,
      refresh_token,
      accessExpiresAt: new Date(Date.now() + ACCESS_TTL_S * 1000),
      refreshExpiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      response: {
        access_token,
        token_type: 'Bearer',
        expires_in: ACCESS_TTL_S,
        refresh_token,
        scope: SCOPE,
      },
    };
  }

  // --- Validation du jeton d'accès (serveur MCP) --------------------------------------

  async authenticate(accessToken: string): Promise<McpPrincipal | null> {
    const connection = await this.prisma.claudeConnection.findUnique({
      where: { accessTokenHash: sha256(accessToken) },
      include: {
        client: { select: { clientName: true, redirectUris: true } },
        user: {
          select: {
            id: true,
            accountId: true,
            organisationId: true,
            roleGlobal: true,
            account: { select: { banned: true, restricted: true } },
          },
        },
      },
    });
    if (!connection || connection.revokedAt || connection.accessExpiresAt < new Date()) {
      return null;
    }
    // Un compte banni perd l'accès immédiatement, comme pour l'app web.
    if (connection.user.account.banned) return null;

    if (
      !connection.lastUsedAt ||
      Date.now() - connection.lastUsedAt.getTime() > LAST_USED_THROTTLE_MS
    ) {
      await this.prisma.claudeConnection.update({
        where: { id: connection.id },
        data: { lastUsedAt: new Date() },
      });
    }

    return {
      connectionId: connection.id,
      assistant: assistantName(connection.client),
      user: {
        userId: connection.user.id,
        accountId: connection.user.accountId,
        organisationId: connection.user.organisationId,
        roleGlobal: connection.user.roleGlobal,
        restricted: connection.user.account.restricted,
      },
    };
  }

  // --- Réglages > Claude ---------------------------------------------------------------

  async listConnections(currentUser: AuthenticatedUser) {
    const connections = await this.prisma.claudeConnection.findMany({
      where: {
        user: { accountId: currentUser.accountId },
        revokedAt: null,
        refreshExpiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        lastUsedAt: true,
        client: { select: { clientName: true, redirectUris: true } },
      },
    });
    const actions = await this.prisma.claudeActionLog.findMany({
      where: { connection: { user: { accountId: currentUser.accountId } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, tool: true, summary: true, success: true, createdAt: true },
    });
    return {
      connections: connections.map((c) => ({
        id: c.id,
        clientName: assistantName(c.client),
        createdAt: c.createdAt,
        lastUsedAt: c.lastUsedAt,
      })),
      recentActions: actions,
    };
  }

  async revoke(currentUser: AuthenticatedUser, connectionId: string) {
    const result = await this.prisma.claudeConnection.updateMany({
      where: { id: connectionId, user: { accountId: currentUser.accountId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) throw new NotFoundException('Connection not found');
  }

  async logAction(
    connectionId: string,
    tool: string,
    success: boolean,
    summary?: string,
    error?: string,
  ) {
    await this.prisma.claudeActionLog.create({
      data: {
        connectionId,
        tool,
        success,
        summary: summary?.slice(0, 200),
        error: error?.slice(0, 300),
      },
    });
  }
}

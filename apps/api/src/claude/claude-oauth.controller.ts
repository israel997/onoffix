import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser, type AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { ClaudeOAuthService, SCOPE } from './claude-oauth.service';

/** URL publique de l'API (derrière le proxy Railway, `trust proxy` donne le bon protocole). */
export function apiBaseUrl(req: Request): string {
  const configured = process.env.API_PUBLIC_URL?.replace(/\/$/, '');
  return configured ?? `${req.protocol}://${req.get('host')}`;
}

function frontendUrl(): string {
  const raw = process.env.FRONTEND_URL ?? 'http://localhost:3000';
  return raw.split(',')[0].trim().replace(/\/$/, '');
}

class AuthorizeDecisionDto {
  @IsString() clientId: string;
  @IsString() redirectUri: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() codeChallenge?: string;
  @IsOptional() @IsString() codeChallengeMethod?: string;
  @IsOptional() @IsString() scope?: string;
  @IsOptional() @IsString() resource?: string;
  @IsOptional() @IsString() organisationId?: string;
  @IsBoolean() approve: boolean;
}

/** Métadonnées de découverte lues par Claude (RFC 9728 et RFC 8414). */
@Public()
@Controller('.well-known')
export class WellKnownController {
  @Get(['oauth-protected-resource', 'oauth-protected-resource/mcp'])
  protectedResource(@Req() req: Request) {
    const base = apiBaseUrl(req);
    return {
      resource: `${base}/mcp`,
      authorization_servers: [base],
      scopes_supported: [SCOPE],
      bearer_methods_supported: ['header'],
      resource_name: 'OOffix',
    };
  }

  @Get(['oauth-authorization-server', 'oauth-authorization-server/mcp'])
  authorizationServer(@Req() req: Request) {
    const base = apiBaseUrl(req);
    return {
      issuer: base,
      authorization_endpoint: `${frontendUrl()}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      scopes_supported: [SCOPE],
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
      token_endpoint_auth_methods_supported: ['none'],
    };
  }
}

@Controller('oauth')
export class ClaudeOAuthController {
  constructor(private readonly oauth: ClaudeOAuthService) {}

  @Public()
  @Post('register')
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  register(@Body() body: Record<string, unknown>) {
    return this.oauth.registerClient(body);
  }

  @Public()
  @Post('token')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  token(@Body() body: Record<string, unknown>) {
    return this.oauth.token(body);
  }

  /** Page d'autorisation (web) : vérifie le client avant d'afficher le consentement. */
  @Get('authorize/client')
  describeClient(@Query('clientId') clientId: string, @Query('redirectUri') redirectUri: string) {
    return this.oauth.describeClient(clientId, redirectUri);
  }

  @Post('authorize/decision')
  @HttpCode(200)
  decide(
    @Req() req: Request,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AuthorizeDecisionDto,
  ) {
    return this.oauth.decide(user, apiBaseUrl(req), dto);
  }
}

/** Réglages > Claude : connexions actives, dernières actions, déconnexion. */
@Controller('claude')
export class ClaudeSettingsController {
  constructor(private readonly oauth: ClaudeOAuthService) {}

  @Get('connections')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.oauth.listConnections(user);
  }

  @Delete('connections/:id')
  @HttpCode(204)
  async revoke(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    await this.oauth.revoke(user, id);
  }
}

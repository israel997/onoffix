import { All, Controller, Logger, Req, Res } from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { apiBaseUrl } from './claude-oauth.controller';
import { ClaudeOAuthService } from './claude-oauth.service';
import { McpToolsService } from './mcp-tools.service';

/**
 * Serveur MCP distant (transport Streamable HTTP, sans état) : chaque requête porte
 * son jeton Bearer, on construit un serveur lié à cet utilisateur, puis on le jette.
 * Public pour le garde JWT de l'app : l'authentification est faite ici avec les
 * jetons OAuth du connecteur, distincts des JWT de session.
 */
@Public()
@Controller('mcp')
export class McpController {
  private readonly logger = new Logger(McpController.name);

  constructor(
    private readonly oauth: ClaudeOAuthService,
    private readonly tools: McpToolsService,
  ) {}

  @All()
  async handle(@Req() req: Request, @Res() res: Response) {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const principal = token ? await this.oauth.authenticate(token) : null;
    if (!principal) {
      const metadata = `${apiBaseUrl(req)}/.well-known/oauth-protected-resource`;
      res
        .status(401)
        .setHeader(
          'WWW-Authenticate',
          `Bearer error="invalid_token", resource_metadata="${metadata}"`,
        )
        .json({ error: 'invalid_token', error_description: 'Missing or invalid access token' });
      return;
    }

    if (req.method !== 'POST') {
      // Sans état : pas de flux SSE persistant ni de session à fermer.
      res.status(405).setHeader('Allow', 'POST').json({ error: 'Method not allowed' });
      return;
    }

    const server = this.tools.build(principal);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      this.logger.error('MCP request failed', err instanceof Error ? err.stack : String(err));
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal server error' },
          id: null,
        });
      }
    }
  }
}

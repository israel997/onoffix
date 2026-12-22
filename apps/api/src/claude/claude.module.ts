import { Module } from '@nestjs/common';
import { BureauxModule } from '../bureaux/bureaux.module';
import { OrganizerModule } from '../organizer/organizer.module';
import { TachesModule } from '../taches/taches.module';
import {
  ClaudeOAuthController,
  ClaudeSettingsController,
  WellKnownController,
} from './claude-oauth.controller';
import { ClaudeOAuthService } from './claude-oauth.service';
import { McpController } from './mcp.controller';
import { McpToolsService } from './mcp-tools.service';

/** Connecteur Claude : OAuth 2.1 (découverte, DCR, PKCE) + serveur MCP `/mcp`. */
@Module({
  imports: [TachesModule, BureauxModule, OrganizerModule],
  controllers: [
    WellKnownController,
    ClaudeOAuthController,
    ClaudeSettingsController,
    McpController,
  ],
  providers: [ClaudeOAuthService, McpToolsService],
})
export class ClaudeModule {}

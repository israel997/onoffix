import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { BureauxModule } from './bureaux/bureaux.module';
import { ChatModule } from './chat/chat.module';
import { ClaudeModule } from './claude/claude.module';
import { RestrictedGuard } from './common/guards/restricted.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { NotificationsModule } from './notifications/notifications.module';
import { OrganisationModule } from './organisation/organisation.module';
import { OrganizerModule } from './organizer/organizer.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjetsModule } from './projets/projets.module';
import { QueueModule } from './queue/queue.module';
import { RapportsModule } from './rapports/rapports.module';
import { RituelModule } from './rituel/rituel.module';
import { StorageModule } from './common/storage.module';
import { TachesModule } from './taches/taches.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    StorageModule,
    PrismaModule,
    AuthModule,
    QueueModule,
    UsersModule,
    BureauxModule,
    OrganisationModule,
    ChatModule,
    OrganizerModule,
    NotificationsModule,
    TachesModule,
    RituelModule,
    ProjetsModule,
    RapportsModule,
    AdminModule,
    ClaudeModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: RestrictedGuard },
  ],
})
export class AppModule {}

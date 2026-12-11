import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { AuthCoreModule } from './core/auth/auth-core.module';
import { AppConfigModule } from './core/config/config.module';
import { FeatureRegistryModule } from './core/features/feature-registry.module';
import { HealthModule } from './core/health/health.module';
import { PrismaModule } from './core/prisma/prisma.module';
import { RedisModule } from './core/redis/redis.module';
import { SecurityModule } from './core/security/security.module';
import { ActivityLogModule } from './features/activity-log/activity-log.module';
import { AdminDashboardModule } from './features/admin-dashboard/admin-dashboard.module';
import { AdminUsersModule } from './features/admin-users/admin-users.module';
import { AuthRegistrationModule } from './features/auth-registration/auth-registration.module';
import { AuthGoogleModule } from './features/auth-google/auth-google.module';
import { AuthSessionsModule } from './features/auth-sessions/auth-sessions.module';
import { NotificationsModule } from './features/notifications/notifications.module';
import { CompaniesModule } from './features/companies/companies.module';
import { ProfileModule } from './features/profile/profile.module';
import { RolesAccessModule } from './features/roles-access/roles-access.module';
import { PasswordResetModule } from './features/password-reset/password-reset.module';
import { UserDashboardModule } from './features/user-dashboard/user-dashboard.module';
import { MatterAccessModule } from './core/matter-access/matter-access.module';
import { MattersModule } from './features/matters/matters.module';
import { RolesMatterAccessModule } from './features/roles-matter-access/roles-matter-access.module';
import { DdRequestsModule } from './features/dd-requests/dd-requests.module';
import { DocumentsModule } from './features/documents/documents.module';
import { DocumentReviewModule } from './features/document-review/document-review.module';
import { InvestorInvitesModule } from './features/investor-invites/investor-invites.module';
import { NdaConsentModule } from './features/nda-consent/nda-consent.module';
import { ApiIntegrationModule } from './features/api-integration/api-integration.module';
import { DealRoomModule } from './features/deal-room/deal-room.module';
import { WatermarkingModule } from './features/watermarking/watermarking.module';
import { StorageModule } from './core/storage/storage.module';

@Module({
  imports: [
    AppConfigModule,
    FeatureRegistryModule,
    AuthCoreModule,
    LoggerModule.forRoot({
      pinoHttp: {
        redact: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
        ],
        customProps: (req) => ({
          requestId: (req as { requestId?: string }).requestId,
        }),
      },
    }),
    PrismaModule,
    RedisModule,
    SecurityModule,
    HealthModule,
    ActivityLogModule,
    AuthRegistrationModule,
    AuthSessionsModule,
    AuthGoogleModule,
    PasswordResetModule,
    AdminUsersModule,
    AdminDashboardModule,
    NotificationsModule,
    RolesAccessModule,
    ProfileModule,
    CompaniesModule,
    UserDashboardModule,
    MatterAccessModule,
    StorageModule,
    RolesMatterAccessModule,
    MattersModule,
    DdRequestsModule,
    DocumentsModule,
    DocumentReviewModule,
    InvestorInvitesModule,
    NdaConsentModule,
    ApiIntegrationModule,
    DealRoomModule,
    WatermarkingModule,
  ],
})
export class AppModule {}

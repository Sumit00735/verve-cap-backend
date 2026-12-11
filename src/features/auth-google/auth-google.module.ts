import { Module } from '@nestjs/common';
import { GoogleIdentityModule } from '../../integrations/google/google-identity.module';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { AuthGoogleController } from './auth-google.controller';
import { AuthGoogleService } from './auth-google.service';

@Module({
  imports: [ActivityLogModule, GoogleIdentityModule],
  controllers: [AuthGoogleController],
  providers: [AuthGoogleService],
})
export class AuthGoogleModule {}

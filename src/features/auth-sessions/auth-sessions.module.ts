import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { AuthSessionsController } from './auth-sessions.controller';
import { AuthSessionsService } from './auth-sessions.service';

@Module({
  imports: [ActivityLogModule],
  controllers: [AuthSessionsController],
  providers: [AuthSessionsService],
})
export class AuthSessionsModule {}

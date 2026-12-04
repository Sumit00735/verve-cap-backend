import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  MatterInvitationsController,
  PublicInvitationsController,
} from './investor-invites.controller';
import { InvestorInvitesService } from './investor-invites.service';

@Module({
  imports: [ActivityLogModule, NotificationsModule],
  controllers: [MatterInvitationsController, PublicInvitationsController],
  providers: [InvestorInvitesService],
})
export class InvestorInvitesModule {}
import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { MatterMembersController } from './matter-members.controller';
import { MatterMembersService } from './matter-members.service';

@Module({
  imports: [ActivityLogModule],
  controllers: [MatterMembersController],
  providers: [MatterMembersService],
})
export class RolesMatterAccessModule {}
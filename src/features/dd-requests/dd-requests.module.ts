import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import {
  DdCommentsController,
  DdInboxController,
  DdListsController,
  DdMatterRequestsController,
  DdProgressController,
} from './dd.controller';
import { DdService } from './dd.service';

@Module({
  imports: [ActivityLogModule],
  controllers: [
    DdListsController,
    DdMatterRequestsController,
    DdProgressController,
    DdCommentsController,
    DdInboxController,
  ],
  providers: [DdService],
})
export class DdRequestsModule {}
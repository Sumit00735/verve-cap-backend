import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import {
  DocumentReviewsController,
  ReviewQueueController,
} from './document-review.controller';
import { DocumentReviewService } from './document-review.service';

@Module({
  imports: [ActivityLogModule],
  controllers: [ReviewQueueController, DocumentReviewsController],
  providers: [DocumentReviewService],
})
export class DocumentReviewModule {}
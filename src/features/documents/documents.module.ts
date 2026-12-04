import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import {
  DocumentsInboxController,
  FoldersController,
  MatterDocumentsController,
} from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [ActivityLogModule],
  controllers: [
    FoldersController,
    MatterDocumentsController,
    DocumentsInboxController,
  ],
  providers: [DocumentsService],
})
export class DocumentsModule {}
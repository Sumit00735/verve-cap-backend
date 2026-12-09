import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { NdaConsentModule } from '../nda-consent/nda-consent.module';
import { WatermarkingModule } from '../watermarking/watermarking.module';
import {
  DocumentsInboxController,
  FoldersController,
  MatterDocumentsController,
} from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [ActivityLogModule, NdaConsentModule, WatermarkingModule],
  controllers: [
    FoldersController,
    MatterDocumentsController,
    DocumentsInboxController,
  ],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
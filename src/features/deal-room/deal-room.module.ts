import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { DocumentsModule } from '../documents/documents.module';
import { NdaConsentModule } from '../nda-consent/nda-consent.module';
import { DealRoomController } from './deal-room.controller';
import { DealRoomService } from './deal-room.service';

@Module({
  imports: [ActivityLogModule, DocumentsModule, NdaConsentModule],
  controllers: [DealRoomController],
  providers: [DealRoomService],
})
export class DealRoomModule {}

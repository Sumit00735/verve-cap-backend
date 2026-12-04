import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { MatterNdaController } from './nda-consent.controller';
import { NdaConsentService } from './nda-consent.service';

@Module({
  imports: [ActivityLogModule],
  controllers: [MatterNdaController],
  providers: [NdaConsentService],
  exports: [NdaConsentService],
})
export class NdaConsentModule {}
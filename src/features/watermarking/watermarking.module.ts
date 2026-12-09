import { Module } from '@nestjs/common';
import { WatermarkingService } from './watermarking.service';

@Module({
  providers: [WatermarkingService],
  exports: [WatermarkingService],
})
export class WatermarkingModule {}

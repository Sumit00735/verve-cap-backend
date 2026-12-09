import { Module } from '@nestjs/common';
import { ProbeIntegrationModule } from '../../integrations/probe/probe.module';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { ProbeCacheService } from './probe-cache.service';
import { ProbeController } from './probe.controller';
import { ProbeService } from './probe.service';
import { ProbeWorker } from './probe.worker';

@Module({
  imports: [ProbeIntegrationModule, ActivityLogModule],
  controllers: [ProbeController],
  providers: [ProbeCacheService, ProbeService, ProbeWorker],
})
export class ApiIntegrationModule {}

import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { AppConfigService } from '../../core/config/config.service';
import { ProbeService } from './probe.service';

const TICK_MS = 60_000;

@Injectable()
export class ProbeWorker implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly probe: ProbeService,
    private readonly config: AppConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.nodeEnv === 'test') {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, TICK_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  private async tick(): Promise<void> {
    if (!this.config.probeConfigured) {
      return;
    }
    try {
      await this.probe.pollUpdateJobs();
    } catch {
      return;
    }
  }
}
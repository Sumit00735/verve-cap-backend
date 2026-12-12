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
  private lastDailyDate: string | null = null;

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
    const ist = new Date(Date.now() + 330 * 60 * 1000);
    const dateKey = ist.toISOString().slice(0, 10);
    if (ist.getUTCHours() === 1 && this.lastDailyDate !== dateKey) {
      this.lastDailyDate = dateKey;
      try {
        await this.probe.runDailyStatus();
      } catch {
        this.lastDailyDate = null;
      }
    }
    try {
      await this.probe.pollUpdateJobs();
    } catch {
      return;
    }
  }
}

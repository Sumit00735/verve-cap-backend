import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../core/config/config.module';
import { AppConfigService } from '../../core/config/config.service';
import { NoopProbeAdapter } from './noop-probe.adapter';
import { ProbeHttpAdapter } from './probe-http.adapter';
import { PROBE_PORT } from './probe.port';

@Module({
  imports: [AppConfigModule],
  providers: [
    NoopProbeAdapter,
    ProbeHttpAdapter,
    {
      provide: PROBE_PORT,
      inject: [AppConfigService, NoopProbeAdapter, ProbeHttpAdapter],
      useFactory: (
        config: AppConfigService,
        noop: NoopProbeAdapter,
        http: ProbeHttpAdapter,
      ) => {
        return config.env.PROBE_TRANSPORT === 'http' ? http : noop;
      },
    },
  ],
  exports: [PROBE_PORT],
})
export class ProbeIntegrationModule {}

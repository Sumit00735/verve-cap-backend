import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../core/config/config.module';
import { AppConfigService } from '../../core/config/config.service';
import { GOOGLE_IDENTITY_PORT } from './google-identity.port';
import { GoogleOauthAdapter } from './google-oauth.adapter';
import { NoopGoogleIdentityAdapter } from './noop-google-identity.adapter';

@Module({
  imports: [AppConfigModule],
  providers: [
    NoopGoogleIdentityAdapter,
    GoogleOauthAdapter,
    {
      provide: GOOGLE_IDENTITY_PORT,
      inject: [
        AppConfigService,
        NoopGoogleIdentityAdapter,
        GoogleOauthAdapter,
      ],
      useFactory: (
        config: AppConfigService,
        noop: NoopGoogleIdentityAdapter,
        oauth: GoogleOauthAdapter,
      ) => {
        return config.env.GOOGLE_TRANSPORT === 'oauth' ? oauth : noop;
      },
    },
  ],
  exports: [GOOGLE_IDENTITY_PORT],
})
export class GoogleIdentityModule {}

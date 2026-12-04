import { Global, Module } from '@nestjs/common';
import { MatterPolicyService } from './matter-policy.service';

@Global()
@Module({
  providers: [MatterPolicyService],
  exports: [MatterPolicyService],
})
export class MatterAccessModule {}
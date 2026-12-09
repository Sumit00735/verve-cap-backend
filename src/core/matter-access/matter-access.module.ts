import { Global, Module } from '@nestjs/common';
import { FolderGrantService } from './folder-grant.service';
import { MatterPolicyService } from './matter-policy.service';

@Global()
@Module({
  providers: [MatterPolicyService, FolderGrantService],
  exports: [MatterPolicyService, FolderGrantService],
})
export class MatterAccessModule {}
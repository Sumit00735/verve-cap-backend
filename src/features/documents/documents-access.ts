import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';

export async function requireMatterView(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
): Promise<void> {
  const membership = await policy.loadMembership(matterId, actor.id);
  if (!policy.can(actor, 'view', { matterId, membership })) {
    throw new AppException('not_found', 'Not found', 404);
  }
}

export async function requireMatterUpload(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
): Promise<void> {
  const membership = await policy.loadMembership(matterId, actor.id);
  if (!policy.can(actor, 'upload', { matterId, membership })) {
    throw new AppException('not_found', 'Not found', 404);
  }
}

export async function requireMatterDownload(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
): Promise<void> {
  const membership = await policy.loadMembership(matterId, actor.id);
  if (!policy.can(actor, 'download', { matterId, membership })) {
    throw new AppException('not_found', 'Not found', 404);
  }
}

export async function requireMatterManage(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
): Promise<void> {
  const membership = await policy.loadMembership(matterId, actor.id);
  if (!policy.can(actor, 'manage', { matterId, membership })) {
    throw new AppException('not_found', 'Not found', 404);
  }
}
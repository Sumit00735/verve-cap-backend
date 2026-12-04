import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';

export async function requireMatterReview(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
): Promise<void> {
  const membership = await policy.loadMembership(matterId, actor.id);
  const canReview = policy.can(actor, 'review', { matterId, membership });
  const canApprove = policy.can(actor, 'approve', { matterId, membership });
  if (!canReview && !canApprove) {
    throw new AppException('not_found', 'Not found', 404);
  }
}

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
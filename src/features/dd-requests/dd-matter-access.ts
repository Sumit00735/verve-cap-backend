import { DdRequestStatus } from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import type { MatterMembership } from '../../core/matter-access/matter-access.types';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { assertDdRequestStatusTransition } from './dd-request-status.transitions';

export async function assertMatterView(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
): Promise<MatterMembership | null> {
  const membership = await policy.loadMembership(matterId, actor.id);
  if (!policy.can(actor, 'view', { matterId, membership })) {
    throw new AppException('not_found', 'Not found', 404);
  }
  return membership;
}

export async function assertMatterManage(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
): Promise<MatterMembership | null> {
  const membership = await policy.loadMembership(matterId, actor.id);
  if (!policy.can(actor, 'manage', { matterId, membership })) {
    throw new AppException('not_found', 'Not found', 404);
  }
  return membership;
}

export function assertStatusChangeAllowed(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
  membership: MatterMembership | null,
  request: { assigneeId: string | null; status: DdRequestStatus },
  toStatus: DdRequestStatus,
): void {
  assertDdRequestStatusTransition(request.status, toStatus);

  if (policy.can(actor, 'manage', { matterId, membership })) {
    return;
  }

  const submitting =
    request.assigneeId === actor.id &&
    policy.can(actor, 'upload', { matterId, membership }) &&
    toStatus === DdRequestStatus.SUBMITTED &&
    (request.status === DdRequestStatus.PENDING ||
      request.status === DdRequestStatus.CLARIFICATION_REQUIRED);

  if (submitting) {
    return;
  }

  const reviewing =
    policy.can(actor, 'review', { matterId, membership }) &&
    [
      DdRequestStatus.CLARIFICATION_REQUIRED,
      DdRequestStatus.APPROVED,
      DdRequestStatus.COMPLETED,
    ].includes(toStatus);

  if (reviewing) {
    return;
  }

  throw new AppException('not_found', 'Not found', 404);
}

export function assertCanComment(
  policy: MatterPolicyService,
  actor: SessionUser,
  matterId: string,
  membership: MatterMembership | null,
): void {
  if (policy.can(actor, 'view', { matterId, membership })) {
    return;
  }
  throw new AppException('not_found', 'Not found', 404);
}
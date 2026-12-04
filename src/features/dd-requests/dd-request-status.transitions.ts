import { DdRequestStatus } from '@prisma/client';
import { AppException } from '../../core/errors/app.exception';

const allowed: Record<DdRequestStatus, DdRequestStatus[]> = {
  [DdRequestStatus.PENDING]: [DdRequestStatus.SUBMITTED],
  [DdRequestStatus.SUBMITTED]: [
    DdRequestStatus.CLARIFICATION_REQUIRED,
    DdRequestStatus.APPROVED,
    DdRequestStatus.COMPLETED,
  ],
  [DdRequestStatus.CLARIFICATION_REQUIRED]: [DdRequestStatus.SUBMITTED],
  [DdRequestStatus.APPROVED]: [DdRequestStatus.COMPLETED],
  [DdRequestStatus.COMPLETED]: [],
};

export function assertDdRequestStatusTransition(
  from: DdRequestStatus,
  to: DdRequestStatus,
): void {
  if (from === to) {
    return;
  }
  if (!allowed[from].includes(to)) {
    throw new AppException('bad_request', 'Invalid request status transition', 400);
  }
}
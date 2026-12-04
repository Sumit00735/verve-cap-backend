import { MatterStatus } from '@prisma/client';
import { AppException } from '../../core/errors/app.exception';

const allowed: Record<MatterStatus, MatterStatus[]> = {
  [MatterStatus.DRAFT]: [MatterStatus.ACTIVE],
  [MatterStatus.ACTIVE]: [MatterStatus.UNDER_REVIEW, MatterStatus.COMPLETED],
  [MatterStatus.UNDER_REVIEW]: [MatterStatus.ACTIVE, MatterStatus.COMPLETED],
  [MatterStatus.COMPLETED]: [MatterStatus.ARCHIVED],
  [MatterStatus.ARCHIVED]: [],
};

export function assertMatterStatusTransition(
  from: MatterStatus,
  to: MatterStatus,
): void {
  if (from === to) {
    return;
  }
  if (!allowed[from].includes(to)) {
    throw new AppException('bad_request', 'Invalid matter status transition', 400);
  }
}
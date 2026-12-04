import { DdRequestStatus } from '@prisma/client';
import { assertDdRequestStatusTransition } from './dd-request-status.transitions';

describe('assertDdRequestStatusTransition', () => {
  it('allows pending to submitted', () => {
    expect(() =>
      assertDdRequestStatusTransition(
        DdRequestStatus.PENDING,
        DdRequestStatus.SUBMITTED,
      ),
    ).not.toThrow();
  });

  it('rejects completed to pending', () => {
    expect(() =>
      assertDdRequestStatusTransition(
        DdRequestStatus.COMPLETED,
        DdRequestStatus.PENDING,
      ),
    ).toThrow();
  });
});
import { severityForLog } from './activity-event-taxonomy';

describe('severityForLog', () => {
  it('treats routine approval as notable, not critical', () => {
    expect(
      severityForLog('user.status_changed', 'PENDING -> ACTIVE'),
    ).toBe('warning');
  });

  it('treats suspend and reject as needs attention', () => {
    expect(
      severityForLog('user.status_changed', 'ACTIVE -> SUSPENDED'),
    ).toBe('critical');
    expect(
      severityForLog('user.status_changed', 'PENDING -> REJECTED'),
    ).toBe('critical');
  });

  it('treats impersonation as notable audit trail', () => {
    expect(severityForLog('user.impersonation_started')).toBe('warning');
    expect(severityForLog('user.impersonation_stopped')).toBe('warning');
  });

  it('flags admin role changes as needs attention', () => {
    expect(severityForLog('user.role_changed', 'USER -> ADMIN')).toBe(
      'critical',
    );
    expect(severityForLog('user.role_changed', 'USER -> USER')).toBe('warning');
  });

  it('keeps probe fetch routine', () => {
    expect(severityForLog('probe.fetch')).toBe('info');
  });
});
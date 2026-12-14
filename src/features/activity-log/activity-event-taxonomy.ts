import type { Prisma } from '@prisma/client';

export type ActivityEventCategory =
  | 'all'
  | 'security'
  | 'users'
  | 'companies'
  | 'matters'
  | 'documents'
  | 'checklists'
  | 'integrations'
  | 'deal_room';

export type ActivityEventSeverity = 'critical' | 'warning' | 'info';

const ACCESS_REVOKED_ACTIONS = new Set([
  'matter.member.revoked',
  'invitation.revoked',
  'deal_room.grants_updated',
]);

const WARNING_ACTIONS = new Set([
  'user.registered',
  'user.impersonation_started',
  'user.impersonation_stopped',
  'user.role_changed',
  'user.status_changed',
  'invitation.sent',
  'document.reviewed',
  'dd.request.status',
  'probe.update.requested',
  'nda.accepted',
]);

const ATTENTION_STATUS_TARGETS = new Set(['SUSPENDED', 'DEACTIVATED', 'REJECTED']);

export function severityForLog(
  action: string,
  detail?: string | null,
): ActivityEventSeverity {
  if (ACCESS_REVOKED_ACTIONS.has(action)) {
    return 'critical';
  }
  if (action === 'user.status_changed') {
    return severityForStatusChange(detail);
  }
  if (action === 'user.role_changed') {
    return severityForRoleChange(detail);
  }
  if (WARNING_ACTIONS.has(action)) {
    return 'warning';
  }
  if (action.includes('revoked')) {
    return 'critical';
  }
  return 'info';
}

/** @deprecated use severityForLog */
export function severityForAction(action: string): ActivityEventSeverity {
  return severityForLog(action);
}

function severityForStatusChange(detail?: string | null): ActivityEventSeverity {
  const to = statusChangeTarget(detail);
  if (to && ATTENTION_STATUS_TARGETS.has(to)) {
    return 'critical';
  }
  return 'warning';
}

function severityForRoleChange(detail?: string | null): ActivityEventSeverity {
  if (!detail) {
    return 'warning';
  }
  const upper = detail.toUpperCase();
  if (upper.includes('-> ADMIN') || upper.includes('ADMIN ->')) {
    return 'critical';
  }
  return 'warning';
}

function statusChangeTarget(detail?: string | null): string | null {
  if (!detail) {
    return null;
  }
  const parts = detail.split('->');
  if (parts.length < 2) {
    return null;
  }
  return parts[parts.length - 1]?.trim().toUpperCase() ?? null;
}

export function categoryForAction(action: string): ActivityEventCategory {
  if (action.startsWith('user.')) {
    return 'security';
  }
  if (action.startsWith('company.')) {
    return 'companies';
  }
  if (action.startsWith('matter.') || action === 'matter.created' || action === 'matter.updated') {
    return 'matters';
  }
  if (action.startsWith('document.') || action === 'document.uploaded') {
    return 'documents';
  }
  if (action.startsWith('dd.')) {
    return 'checklists';
  }
  if (action.startsWith('probe.')) {
    return 'integrations';
  }
  if (action.startsWith('deal_room.') || action.startsWith('invitation.') || action === 'nda.accepted') {
    return 'deal_room';
  }
  return 'users';
}

export function categoryWhere(
  category: ActivityEventCategory,
): Prisma.ActivityLogWhereInput | null {
  if (category === 'all') {
    return null;
  }
  const prefixes: Record<Exclude<ActivityEventCategory, 'all'>, string[]> = {
    security: ['user.'],
    users: ['user.'],
    companies: ['company.'],
    matters: ['matter.'],
    documents: ['document.'],
    checklists: ['dd.'],
    integrations: ['probe.'],
    deal_room: ['deal_room.', 'invitation.', 'nda.'],
  };
  const rules = prefixes[category];
  if (category === 'security') {
    return {
      action: {
        in: [
          'user.impersonation_started',
          'user.impersonation_stopped',
          'user.role_changed',
          'user.status_changed',
          'user.login_google',
          'user.registered',
          'user.profile_updated',
        ],
      },
    };
  }
  return {
    OR: rules.map((prefix) => ({
      action: { startsWith: prefix },
    })),
  };
}

function statusChangeCriticalWhere(): Prisma.ActivityLogWhereInput {
  return {
    action: 'user.status_changed',
    OR: [
      { detail: { contains: '-> SUSPENDED', mode: 'insensitive' } },
      { detail: { contains: '-> DEACTIVATED', mode: 'insensitive' } },
      { detail: { contains: '-> REJECTED', mode: 'insensitive' } },
    ],
  };
}

function roleChangeCriticalWhere(): Prisma.ActivityLogWhereInput {
  return {
    action: 'user.role_changed',
    OR: [
      { detail: { contains: '-> ADMIN', mode: 'insensitive' } },
      { detail: { contains: 'ADMIN ->', mode: 'insensitive' } },
    ],
  };
}

export function severityWhere(
  severity: ActivityEventSeverity,
): Prisma.ActivityLogWhereInput {
  if (severity === 'critical') {
    return {
      OR: [
        { action: { in: [...ACCESS_REVOKED_ACTIONS] } },
        { action: { contains: 'revoked', mode: 'insensitive' } },
        statusChangeCriticalWhere(),
        roleChangeCriticalWhere(),
      ],
    };
  }
  if (severity === 'warning') {
    return {
      AND: [
        {
          NOT: {
            OR: [
              { action: { in: [...ACCESS_REVOKED_ACTIONS] } },
              { action: { contains: 'revoked', mode: 'insensitive' } },
              statusChangeCriticalWhere(),
              roleChangeCriticalWhere(),
            ],
          },
        },
        {
          OR: [
            { action: { in: [...WARNING_ACTIONS] } },
            {
              action: 'user.status_changed',
              NOT: statusChangeCriticalWhere(),
            },
          ],
        },
      ],
    };
  }
  return {
    NOT: {
      OR: [
        { action: { in: [...ACCESS_REVOKED_ACTIONS] } },
        { action: { contains: 'revoked', mode: 'insensitive' } },
        statusChangeCriticalWhere(),
        roleChangeCriticalWhere(),
        { action: { in: [...WARNING_ACTIONS] } },
        { action: 'user.status_changed' },
      ],
    },
  };
}

const KNOWN_ACTIONS = [
  'user.registered',
  'user.login_google',
  'user.profile_updated',
  'user.status_changed',
  'user.role_changed',
  'user.impersonation_started',
  'user.impersonation_stopped',
  'company.created',
  'company.updated',
  'matter.created',
  'matter.updated',
  'matter.member.added',
  'matter.member.updated',
  'matter.member.revoked',
  'document.uploaded',
  'document.reviewed',
  'dd.list.created',
  'dd.request.created',
  'dd.request.status',
  'dd.request.comment',
  'probe.fetch',
  'probe.update.requested',
  'probe.update.fulfilled',
  'invitation.sent',
  'invitation.revoked',
  'nda.accepted',
  'deal_room.download',
  'deal_room.grants_updated',
] as const;
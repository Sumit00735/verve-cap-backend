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

const CRITICAL_ACTIONS = new Set([
  'user.impersonation_started',
  'user.impersonation_stopped',
  'user.role_changed',
  'user.status_changed',
  'matter.member.revoked',
  'invitation.revoked',
  'deal_room.grants_updated',
]);

const WARNING_ACTIONS = new Set([
  'user.registered',
  'invitation.sent',
  'document.reviewed',
  'dd.request.status',
  'probe.update.requested',
  'nda.accepted',
]);

export function severityForAction(action: string): ActivityEventSeverity {
  if (CRITICAL_ACTIONS.has(action)) {
    return 'critical';
  }
  if (WARNING_ACTIONS.has(action)) {
    return 'warning';
  }
  if (action.includes('revoked') || action.includes('impersonation')) {
    return 'critical';
  }
  return 'info';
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

export function severityWhere(
  severity: ActivityEventSeverity,
): Prisma.ActivityLogWhereInput {
  if (severity === 'critical') {
    return {
      OR: [
        { action: { in: [...CRITICAL_ACTIONS] } },
        { action: { contains: 'revoked', mode: 'insensitive' } },
        { action: { contains: 'impersonation', mode: 'insensitive' } },
      ],
    };
  }
  if (severity === 'warning') {
    return { action: { in: [...WARNING_ACTIONS] } };
  }
  return {
    NOT: {
      OR: [
        { action: { in: [...CRITICAL_ACTIONS] } },
        { action: { contains: 'revoked', mode: 'insensitive' } },
        { action: { contains: 'impersonation', mode: 'insensitive' } },
        { action: { in: [...WARNING_ACTIONS] } },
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
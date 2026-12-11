import { defineFeature } from './define-feature';

export const registeredFeatures = [
  defineFeature({ key: 'health', permissions: [] }),
  defineFeature({ key: 'auth-registration', permissions: [] }),
  defineFeature({
    key: 'auth-sessions',
    permissions: [],
  }),
  defineFeature({
    key: 'auth-google',
    dependsOn: ['auth-sessions'],
    permissions: [],
  }),
  defineFeature({
    key: 'password-reset',
    dependsOn: ['auth-sessions'],
    permissions: [],
  }),
  defineFeature({
    key: 'admin-users',
    dependsOn: ['auth-sessions'],
    permissions: ['admin.users.read', 'admin.users.write'],
  }),
  defineFeature({
    key: 'admin-dashboard',
    dependsOn: ['admin-users'],
    permissions: ['admin.dashboard.read'],
  }),
  defineFeature({
    key: 'activity-log',
    dependsOn: ['admin-users'],
    permissions: ['admin.activity.read'],
  }),
  defineFeature({
    key: 'notifications',
    dependsOn: ['auth-sessions'],
    permissions: ['admin.emails.read'],
  }),
  defineFeature({
    key: 'roles-access',
    dependsOn: ['admin-users'],
    permissions: ['admin.users.write'],
  }),
  defineFeature({
    key: 'profile',
    dependsOn: ['auth-sessions'],
    permissions: [],
  }),
  defineFeature({
    key: 'companies',
    dependsOn: ['roles-access'],
    permissions: [],
  }),
  defineFeature({
    key: 'user-dashboard',
    dependsOn: ['companies'],
    permissions: [],
  }),
  defineFeature({
    key: 'api-integration',
    dependsOn: ['companies'],
    permissions: [],
  }),
  defineFeature({
    key: 'roles-matter-access',
    dependsOn: ['auth-sessions'],
    permissions: ['matter.members.read', 'matter.members.write'],
  }),
  defineFeature({
    key: 'matters',
    dependsOn: ['roles-matter-access', 'companies'],
    permissions: ['matter.read', 'matter.write'],
  }),
  defineFeature({
    key: 'dd-requests',
    dependsOn: ['matters'],
    permissions: ['dd.read', 'dd.write'],
  }),
  defineFeature({
    key: 'documents',
    dependsOn: ['matters'],
    permissions: ['document.read', 'document.write'],
  }),
  defineFeature({
    key: 'document-review',
    dependsOn: ['documents', 'dd-requests'],
    permissions: ['document.review'],
  }),
  defineFeature({
    key: 'investor-invites',
    dependsOn: ['matters', 'roles-matter-access'],
    permissions: ['invitation.write'],
  }),
  defineFeature({
    key: 'nda-consent',
    dependsOn: ['matters', 'investor-invites'],
    permissions: [],
  }),
  defineFeature({
    key: 'deal-room',
    dependsOn: ['documents', 'nda-consent'],
    permissions: [],
  }),
  defineFeature({
    key: 'watermarking',
    dependsOn: ['documents', 'deal-room'],
    permissions: [],
  }),
];

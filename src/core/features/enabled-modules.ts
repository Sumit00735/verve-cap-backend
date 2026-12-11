/** Plug-and-play switchboard. Set a key to true to mount it. FEATURES_ENABLED env overrides when set. */
export const enabledModules = {
  health: true,

  'auth-registration': true,
  'auth-sessions': true,
  'auth-google': true,
  'password-reset': true,

  'admin-users': true,
  'admin-dashboard': true,
  'activity-log': true,
  notifications: true,
  'roles-access': true,
  profile: true,
  companies: true,
  'user-dashboard': true,
  'api-integration': true,
  'roles-matter-access': true,
  matters: true,
  'dd-requests': true,
  documents: true,
  'document-review': true,
  'investor-invites': true,
  'nda-consent': true,
  'deal-room': true,
  watermarking: true,
} as const;

export type ModuleKey = keyof typeof enabledModules;

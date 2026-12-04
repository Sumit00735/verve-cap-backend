import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'investor-invites',
  dependsOn: ['matters', 'roles-matter-access'],
  permissions: ['invitation.write'],
});
import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'roles-matter-access',
  dependsOn: ['auth-sessions'],
  permissions: ['matter.members.read', 'matter.members.write'],
});
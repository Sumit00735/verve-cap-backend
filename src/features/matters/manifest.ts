import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'matters',
  dependsOn: ['roles-matter-access', 'companies'],
  permissions: ['matter.read', 'matter.write'],
});
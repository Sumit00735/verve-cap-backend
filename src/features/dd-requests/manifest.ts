import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'dd-requests',
  dependsOn: ['matters'],
  permissions: ['dd.read', 'dd.write'],
});
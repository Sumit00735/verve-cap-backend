import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'documents',
  dependsOn: ['matters'],
  permissions: ['document.read', 'document.write'],
});
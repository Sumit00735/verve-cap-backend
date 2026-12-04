import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'document-review',
  dependsOn: ['documents', 'dd-requests'],
  permissions: ['document.review'],
});
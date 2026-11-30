import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'user-dashboard',
  dependsOn: ['companies'],
  permissions: [],
});
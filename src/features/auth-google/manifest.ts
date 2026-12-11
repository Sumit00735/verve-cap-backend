import { defineFeature } from '../../core/features/define-feature';

export default defineFeature({
  key: 'auth-google',
  dependsOn: ['auth-sessions'],
  permissions: [],
});

import { createHash } from 'node:crypto';

export const DEFAULT_NDA_BODY = `DealDesk confidentiality undertaking (placeholder — replace with client-approved legal text before production).

You agree to treat all non-public information made available in this matter as confidential, use it only for evaluating the transaction, and not disclose it except to advisors bound by equivalent obligations.
`;

export const DEFAULT_NDA_TEXT_HASH = createHash('sha256')
  .update(DEFAULT_NDA_BODY, 'utf8')
  .digest('hex');
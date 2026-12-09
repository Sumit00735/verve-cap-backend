export type ProbeEntityKind = 'COMPANY' | 'LLP' | 'PNP';

export type ProbeSearchHit = {
  kind: 'COMPANY' | 'LLP';
  legalName: string;
  identifier: string;
  status: string | null;
};

export type ProbePdfResult = {
  bytes: Buffer;
  contentType: string;
  fileName: string;
};

export type ProbeUpdateStatusValue = 'REQUESTED' | 'FULFILLED' | 'CANCELLED';

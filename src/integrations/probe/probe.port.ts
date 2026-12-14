import type {
  ProbeEntityKind,
  ProbePdfResult,
  ProbeSearchHit,
  ProbeUpdateStatusValue,
} from './probe.types';

export const PROBE_PORT = Symbol('PROBE_PORT');

export interface ProbePort {
  searchEntities(name: string): Promise<ProbeSearchHit[]>;
  getDataStatus(
    kind: ProbeEntityKind,
    identifier: string,
  ): Promise<Record<string, unknown>>;
  getBaseDetails(
    kind: ProbeEntityKind,
    identifier: string,
  ): Promise<Record<string, unknown>>;
  getComprehensiveDetails(
    kind: ProbeEntityKind,
    identifier: string,
  ): Promise<Record<string, unknown>>;
  updateComprehensive(
    kind: ProbeEntityKind,
    identifier: string,
  ): Promise<{ requestId: string }>;
  getUpdateStatus(
    kind: ProbeEntityKind,
    identifier: string,
    requestId: string,
  ): Promise<{ status: ProbeUpdateStatusValue }>;
  getDirector(dinOrPan: string): Promise<Record<string, unknown>>;
  getDirectorNetwork(dinOrPan: string): Promise<Record<string, unknown>>;
  getReferenceDocument(
    kind: ProbeEntityKind,
    identifier: string,
    docType: string,
  ): Promise<ProbePdfResult | Record<string, unknown>>;
  getReferenceDocumentById(
    kind: ProbeEntityKind,
    identifier: string,
    docType: string,
    docId: string,
  ): Promise<ProbePdfResult>;
}

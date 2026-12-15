import type { ProbeEntityKind } from './probe.types';
import { probeEntityIdentifierQuery } from './probe-entity-query';

const REFERENCE_DOCUMENT_TYPE: Record<string, string> = {
  aoa: 'AOA',
  moa: 'MOA',
  coi: 'COI',
  inc20a: 'INC_20A',
  aoc4: 'AOC_4',
  mgt7: 'MGT_7',
  credit_rationale: 'CREDIT_RATING_RATIONALE',
  form8: 'FORM_8',
  form11: 'FORM_11',
};

export function probeReferenceDocumentTypeParam(docType: string): string {
  const key = docType.trim().toLowerCase();
  return REFERENCE_DOCUMENT_TYPE[key] ?? docType.trim().toUpperCase();
}

export function probeReferenceDocumentQuery(
  kind: ProbeEntityKind,
  docType: string,
): Record<string, string> {
  return {
    ...probeEntityIdentifierQuery(kind),
    document_type: probeReferenceDocumentTypeParam(docType),
  };
}

export function probeReferenceDocumentByIdQuery(
  kind: ProbeEntityKind,
  docId: string,
  catalogDocType?: string,
): Record<string, string> {
  const query: Record<string, string> = {
    ...probeEntityIdentifierQuery(kind),
    'doc-id': docId,
  };
  if (catalogDocType?.trim()) {
    query.document_type = probeReferenceDocumentTypeParam(catalogDocType);
  }
  return query;
}
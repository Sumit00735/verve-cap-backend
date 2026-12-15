import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import type { ProbePort } from './probe.port';
import {
  asRecord,
  decodePdfBase64,
  maybeDecryptProbeBody,
  pickString,
  unwrapProbePayload,
} from './probe-payload';
import { probeCatalogMissMessage } from './probe-catalog-miss';
import {
  probeReferenceDocumentByIdQuery,
  probeReferenceDocumentQuery,
} from './probe-document-query';
import { probeEntityIdentifierQuery } from './probe-entity-query';
import { isProbeCompanyCin, isProbeLlpin } from './probe-identifier';
import {
  parseProbeSearchHits,
  probeNameSearchQuery,
} from './probe-search';
import type {
  ProbeEntityKind,
  ProbePdfResult,
  ProbeSearchHit,
  ProbeUpdateStatusValue,
} from './probe.types';

@Injectable()
export class ProbeHttpAdapter implements ProbePort {
  constructor(private readonly config: AppConfigService) {}

  async searchEntities(name: string): Promise<ProbeSearchHit[]> {
    const term = name.trim();
    if (isProbeCompanyCin(term)) {
      return this.searchCompanyByIdentifier(term);
    }
    if (isProbeLlpin(term)) {
      return this.searchLlpByIdentifier(term);
    }
    const query = probeNameSearchQuery(term);
    let raw: unknown;
    try {
      raw = await this.requestJson('GET', this.proPath('/entities/'), query);
    } catch (error) {
      if (
        error instanceof AppException &&
        error.code === 'probe_entity_unavailable'
      ) {
        return [];
      }
      throw error;
    }
    return parseProbeSearchHits(unwrapProbePayload(raw));
  }

  getDataStatus(kind: ProbeEntityKind, identifier: string) {
    return this.entityJson(kind, identifier, 'datastatus');
  }

  getBaseDetails(kind: ProbeEntityKind, identifier: string) {
    return this.entityJson(kind, identifier, 'base-details');
  }

  getComprehensiveDetails(kind: ProbeEntityKind, identifier: string) {
    return this.entityJson(kind, identifier, 'comprehensive-details');
  }

  async updateComprehensive(kind: ProbeEntityKind, identifier: string) {
    const payload = unwrapProbePayload(
      await this.requestJson(
        'POST',
        this.entityPath(kind, identifier, 'update'),
        probeEntityIdentifierQuery(kind),
      ),
    );
    const requestId = pickString(payload, ['request_id', 'requestId', 'id']);
    if (!requestId) {
      throw new AppException(
        'probe_update_failed',
        'Probe did not return a request_id',
        502,
      );
    }
    return { requestId };
  }

  async getUpdateStatus(
    kind: ProbeEntityKind,
    identifier: string,
    requestId: string,
  ) {
    const payload = unwrapProbePayload(
      await this.requestJson(
        'GET',
        this.entityPath(kind, identifier, 'get-update-status'),
        {
          request_id: requestId,
          ...probeEntityIdentifierQuery(kind),
        },
      ),
    );
    const raw = pickString(payload, ['status', 'update_status']) ?? 'REQUESTED';
    const status = this.normalizeUpdateStatus(raw);
    return { status };
  }

  getDirector(dinOrPan: string) {
    return this.requestJson(
      'GET',
      this.proPath(`/directors/${encodeURIComponent(dinOrPan)}`),
    ).then(unwrapProbePayload);
  }

  getDirectorNetwork(dinOrPan: string) {
    const id = dinOrPan.trim();
    const query = /^\d{8}$/.test(id) ? { din: id } : { pan: id };
    return this.requestJson('GET', this.proPath('/director/network'), query).then(
      unwrapProbePayload,
    );
  }

  async getReferenceDocument(
    kind: ProbeEntityKind,
    identifier: string,
    docType: string,
  ) {
    if (kind === 'PNP') {
      throw new AppException(
        'bad_request',
        'P&P documents require a document id',
        400,
      );
    }
    return this.requestReferenceDocument(
      kind,
      identifier,
      ['reference-document', 'get-reference-document'],
      probeReferenceDocumentQuery(kind, docType),
    );
  }

  async getReferenceDocumentById(
    kind: ProbeEntityKind,
    identifier: string,
    docType: string,
    docId: string,
  ): Promise<ProbePdfResult> {
    const query = probeReferenceDocumentByIdQuery(kind, docId, docType);
    const result = await this.requestReferenceDocument(
      kind,
      identifier,
      ['reference-document-by-id', 'get-reference-document-by-id'],
      query,
    );
    if (Buffer.isBuffer((result as ProbePdfResult).bytes)) {
      return result as ProbePdfResult;
    }
    throw new AppException(
      'probe_document_failed',
      'Probe did not return a PDF document',
      502,
    );
  }

  private async searchCompanyByIdentifier(
    cin: string,
  ): Promise<ProbeSearchHit[]> {
    try {
      const base = await this.getBaseDetails('COMPANY', cin);
      return [this.companyHitFromBase(cin, base)];
    } catch (error) {
      if (
        error instanceof AppException &&
        error.code === 'probe_entity_unavailable'
      ) {
        return [];
      }
      throw error;
    }
  }

  private async searchLlpByIdentifier(
    llpin: string,
  ): Promise<ProbeSearchHit[]> {
    try {
      const base = await this.getBaseDetails('LLP', llpin);
      const llp = asRecord(base.llp) ?? base;
      const legalName = pickString(llp, ['legal_name', 'legalName']);
      const identifier = pickString(llp, ['llpin', 'LLPIN']) ?? llpin;
      if (!legalName) {
        return [];
      }
      return [
        {
          kind: 'LLP',
          legalName,
          identifier,
          status: pickString(llp, ['status', 'efiling_status']),
        },
      ];
    } catch (error) {
      if (
        error instanceof AppException &&
        error.code === 'probe_entity_unavailable'
      ) {
        return [];
      }
      throw error;
    }
  }

  private companyHitFromBase(
    cin: string,
    base: Record<string, unknown>,
  ): ProbeSearchHit {
    const company = asRecord(base.company) ?? base;
    const legalName =
      pickString(company, ['legal_name', 'legalName']) ?? cin;
    const identifier = pickString(company, ['cin', 'CIN']) ?? cin;
    return {
      kind: 'COMPANY',
      legalName,
      identifier,
      status: pickString(company, ['efiling_status', 'status', 'company_status']),
    };
  }

  private async entityJson(
    kind: ProbeEntityKind,
    identifier: string,
    suffix: string,
  ) {
    return unwrapProbePayload(
      await this.requestJson(
        'GET',
        this.entityPath(kind, identifier, suffix),
        probeEntityIdentifierQuery(kind),
      ),
    );
  }

  private entityPath(
    kind: ProbeEntityKind,
    identifier: string,
    suffix: string,
  ): string {
    const segment =
      kind === 'COMPANY' ? 'companies' : kind === 'LLP' ? 'llps' : 'pnps';
    return this.proPath(
      `/${segment}/${encodeURIComponent(identifier)}/${suffix}`,
    );
  }

  private async requestReferenceDocument(
    kind: ProbeEntityKind,
    identifier: string,
    suffixes: string[],
    query: Record<string, string>,
  ): Promise<ProbePdfResult | Record<string, unknown>> {
    let lastError: unknown;
    for (const suffix of suffixes) {
      try {
        return await this.requestDocumentOrJson(
          this.reportsPath(kind, identifier, suffix),
          query,
        );
      } catch (error) {
        lastError = error;
        if (
          error instanceof AppException &&
          (error.statusCode === 404 || error.code === 'probe_entity_unavailable')
        ) {
          continue;
        }
        throw error;
      }
    }
    if (lastError instanceof Error) {
      throw lastError;
    }
    throw new AppException(
      'probe_document_failed',
      'Document is not available from the corporate data provider',
      404,
    );
  }

  private reportsPath(
    kind: ProbeEntityKind,
    identifier: string,
    suffix: string,
  ): string {
    const segment =
      kind === 'COMPANY' ? 'companies' : kind === 'LLP' ? 'llps' : 'pnps';
    const prefix = this.config.env.PROBE_REPORTS_PREFIX.replace(/^\/+|\/+$/g, '');
    return `/${prefix}/${segment}/${encodeURIComponent(identifier)}/${suffix}`;
  }

  private proPath(path: string): string {
    const prefix = this.config.env.PROBE_PATH_PREFIX.replace(/^\/+|\/+$/g, '');
    const suffix = path.startsWith('/') ? path : `/${path}`;
    return `/${prefix}${suffix}`;
  }

  private normalizeUpdateStatus(raw: string): ProbeUpdateStatusValue {
    const value = raw.trim().toUpperCase();
    if (value === 'FULFILLED') {
      return 'FULFILLED';
    }
    if (value === 'CANCELLED' || value === 'CANCELED') {
      return 'CANCELLED';
    }
    return 'REQUESTED';
  }

  private async requestDocumentOrJson(
    path: string,
    query?: Record<string, string>,
  ): Promise<ProbePdfResult | Record<string, unknown>> {
    const response = await this.send('GET', path, query);
    const contentType = response.headers.get('content-type') ?? '';
    const raw = Buffer.from(await response.arrayBuffer());
    if (contentType.includes('application/pdf') || raw.subarray(0, 4).toString() === '%PDF') {
      return {
        bytes: raw,
        contentType: 'application/pdf',
        fileName: 'probe-document.pdf',
      };
    }
    const text = raw.toString('utf8');
    const parsed = unwrapProbePayload(
      maybeDecryptProbeBody(
        text,
        this.config.env.PROBE_AES_KEY,
        this.config.env.PROBE_AES_IV,
      ),
    );
    const b64 =
      pickString(parsed, ['document', 'pdf', 'file', 'content', 'data']) ??
      (typeof parsed.document === 'string' ? parsed.document : null);
    if (b64 && /^[A-Za-z0-9+/=\s]+$/.test(b64) && b64.length > 80) {
      return {
        bytes: decodePdfBase64(b64),
        contentType: 'application/pdf',
        fileName: pickString(parsed, ['file_name', 'filename']) ?? 'probe-document.pdf',
      };
    }
    return parsed;
  }

  private async requestJson(
    method: 'GET' | 'POST',
    path: string,
    query?: Record<string, string>,
  ): Promise<unknown> {
    const response = await this.send(method, path, query);
    const text = await response.text();
    try {
      return maybeDecryptProbeBody(
        text,
        this.config.env.PROBE_AES_KEY,
        this.config.env.PROBE_AES_IV,
      );
    } catch {
      throw new AppException('probe_bad_response', 'Probe returned invalid JSON', 502);
    }
  }

  private async send(
    method: 'GET' | 'POST',
    path: string,
    query?: Record<string, string>,
  ): Promise<Response> {
    const key = this.config.env.PROBE_API_KEY;
    if (!key) {
      throw new AppException('probe_unconfigured', 'Probe API key is not configured', 503);
    }
    const url = new URL(path.replace(/^\//, ''), `${this.config.env.PROBE_BASE_URL}/`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        url.searchParams.set(k, v);
      }
    }
    const headers = new Headers({
      Accept: 'application/pdf, application/json;q=0.9, */*;q=0.8',
      [this.config.env.PROBE_API_KEY_HEADER]: key,
    });
    if (this.config.env.PROBE_API_VERSION) {
      headers.set('x-api-version', this.config.env.PROBE_API_VERSION);
    }
    const response = await fetch(url, {
      method,
      headers,
    });
    if (!response.ok) {
      const upstream = await readProbeErrorDetail(response);
      if (response.status === 403 || response.status === 401) {
        const hint =
          upstream?.toLowerCase().includes('missing authentication token')
            ? ' Probe returned a gateway error for an invalid URL path; use entity paths such as /companies/{CIN}/base-details with identifier_type.'
            : '';
        throw new AppException(
          'probe_forbidden',
          (upstream ??
            `Probe rejected the request (${response.status}). Verify PROBE_API_KEY matches PROBE_PATH_PREFIX (production: probe_pro + production key; sandbox: probe_pro_sandbox + sandbox key).`) +
            hint,
          503,
        );
      }
      if (
        response.status === 404 ||
        (response.status === 400 &&
          upstream &&
          probeCatalogMissMessage(upstream))
      ) {
        const sandboxHint = this.config.probeSandbox
          ? ' On sandbox, search by name (e.g. jioo) and open a CIN from those results.'
          : '';
        throw new AppException(
          'probe_entity_unavailable',
          (upstream ??
            'This identifier is not in the Probe catalog for your API environment.') +
            sandboxHint,
          404,
        );
      }
      if (response.status === 400) {
        throw new AppException(
          'probe_bad_request',
          upstream ??
            `Probe rejected the request (400). Check PROBE_PATH_PREFIX, x-api-version (${this.config.env.PROBE_API_VERSION}), and filter parameters.`,
          502,
        );
      }
      throw new AppException(
        'probe_upstream_error',
        upstream ?? `Probe request failed (${response.status})`,
        502,
      );
    }
    return response;
  }
}

async function readProbeErrorDetail(response: Response): Promise<string | null> {
  const text = await response.text();
  if (!text.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(text) as unknown;
    const record =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    if (!record) {
      return text.slice(0, 240);
    }
    const nested = record.error;
    const nestedRecord =
      nested && typeof nested === 'object' && !Array.isArray(nested)
        ? (nested as Record<string, unknown>)
        : null;
    const fromNested = nestedRecord
      ? pickString(nestedRecord, ['message', 'Message', 'detail'])
      : null;
    return (
      pickString(record, ['message', 'Message', 'error', 'detail', 'description']) ??
      fromNested ??
      text.slice(0, 240)
    );
  } catch {
    return text.slice(0, 240);
  }
}

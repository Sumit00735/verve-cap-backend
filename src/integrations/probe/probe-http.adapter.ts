import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import type { ProbePort } from './probe.port';
import {
  asArray,
  asRecord,
  decodePdfBase64,
  maybeDecryptProbeBody,
  pickString,
  unwrapProbePayload,
} from './probe-payload';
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
    let raw: unknown;
    try {
      raw = await this.requestJson('GET', this.proPath('/entities'), {
        name: name.trim(),
      });
    } catch (error) {
      if (
        error instanceof AppException &&
        error.code === 'probe_entity_unavailable'
      ) {
        return [];
      }
      throw error;
    }
    const payload = unwrapProbePayload(raw);
    const entities = asRecord(payload.entities) ?? payload;
    const companies = asArray(entities.companies);
    const llps = asArray(entities.llps);
    const hits: ProbeSearchHit[] = [];
    for (const row of companies) {
      const rec = asRecord(row);
      if (!rec) {
        continue;
      }
      const identifier = pickString(rec, ['cin', 'CIN']);
      const legalName = pickString(rec, ['legal_name', 'legalName', 'name']);
      if (!identifier || !legalName) {
        continue;
      }
      hits.push({
        kind: 'COMPANY',
        legalName,
        identifier,
        status: pickString(rec, ['status', 'efiling_status']),
      });
    }
    for (const row of llps) {
      const rec = asRecord(row);
      if (!rec) {
        continue;
      }
      const identifier = pickString(rec, ['llpin', 'LLPIN']);
      const legalName = pickString(rec, ['legal_name', 'legalName', 'name']);
      if (!identifier || !legalName) {
        continue;
      }
      hits.push({
        kind: 'LLP',
        legalName,
        identifier,
        status: pickString(rec, ['status', 'efiling_status']),
      });
    }
    return hits;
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
        kind === 'PNP' ? { identifier_type: 'PAN' } : undefined,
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
          ...(kind === 'PNP' ? { identifier_type: 'PAN' } : {}),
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

  async getReferenceDocument(kind: ProbeEntityKind, identifier: string) {
    if (kind === 'PNP') {
      throw new AppException(
        'bad_request',
        'P&P documents require a document id',
        400,
      );
    }
    const path = this.reportsPath(kind, identifier, 'reference-document');
    return this.requestDocumentOrJson(
      path,
      kind === 'PNP' ? { identifier_type: 'PAN' } : undefined,
    );
  }

  async getReferenceDocumentById(
    kind: ProbeEntityKind,
    identifier: string,
    docId: string,
  ): Promise<ProbePdfResult> {
    const query: Record<string, string> = { doc_id: docId };
    if (kind === 'PNP') {
      query.identifier_type = 'PAN';
    }
    const result = await this.requestDocumentOrJson(
      this.reportsPath(kind, identifier, 'reference-document-by-id'),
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

  private async entityJson(
    kind: ProbeEntityKind,
    identifier: string,
    suffix: string,
  ) {
    const query = kind === 'PNP' ? { identifier_type: 'PAN' } : undefined;
    return unwrapProbePayload(
      await this.requestJson(
        'GET',
        this.entityPath(kind, identifier, suffix),
        query,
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
      accept: 'application/json',
      [this.config.env.PROBE_API_KEY_HEADER]: key,
    });
    const response = await fetch(url, {
      method,
      headers,
    });
    if (!response.ok) {
      const code =
        response.status === 404
          ? 'probe_entity_unavailable'
          : 'probe_upstream_error';
      const message =
        response.status === 404
          ? 'This identifier is not available in the Probe sandbox or catalog'
          : `Probe request failed (${response.status})`;
      throw new AppException(code, message, response.status === 404 ? 404 : 502);
    }
    return response;
  }
}

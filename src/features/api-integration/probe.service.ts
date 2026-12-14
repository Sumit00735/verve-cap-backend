import { Inject, Injectable } from '@nestjs/common';
import {
  ApiConnectionStatus,
  Prisma,
  ProbeEndpointKey,
  ProbeEntityType,
  ProbeUpdateJobStatus,
  SyncRunStatus,
  SyncRunType,
} from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RedisService } from '../../core/redis/redis.service';
import { S3ObjectStorageService } from '../../core/storage/s3-object-storage.service';
import { normalizeCompanyName, normalizeIdentifier } from '../companies/normalize-company';
import { ActivityLogService } from '../activity-log/activity-log.service';
import type { ProbePort } from '../../integrations/probe/probe.port';
import { PROBE_PORT } from '../../integrations/probe/probe.port';
import type { ProbeEntityKind, ProbePdfResult } from '../../integrations/probe/probe.types';
import {
  isProbeEnvironmentEntityMiss,
  probeCatalogMissMessage,
} from '../../integrations/probe/probe-catalog-miss';
import { isProbeTrackableIdentifier } from '../../integrations/probe/probe-identifier';
import { asRecord, pickString } from '../../integrations/probe/probe-payload';
import { buildCompanyProbeExcelBuffer } from './probe-company-excel-export';
import { isProbeRecordFresh } from './probe-cache-policy';
import { ProbeCacheService } from './probe-cache.service';
import {
  buildCompanySections,
  buildDirectorSections,
  buildLlpSections,
  buildPnpSections,
  probeDocumentIdsForCatalog,
  extractLastDetailsUpdated,
  extractLastUpdated,
} from './probe-view';
import {
  probeDocumentFileName,
  probeDocumentStorageKey,
} from './probe-document-storage';
import {
  parseProbeDate,
  shouldQueueProbeComprehensiveUpdate,
  UPDATE_POLL_AFTER_MS,
} from './probe-workflow';

const SOURCE_KEY = 'PROBE42';

const DOCUMENT_CATALOG: Record<
  ProbeEntityKind,
  { type: string; label: string; availability: string; needsDocId: boolean; section: string }[]
> = {
  COMPANY: [
    { type: 'aoa', label: 'Article of Association (AOA)', availability: 'Latest as available', needsDocId: false, section: '-' },
    { type: 'moa', label: 'Memorandum of Association (MOA)', availability: 'Latest as available', needsDocId: false, section: '-' },
    { type: 'coi', label: 'Certificate of Incorporation (COI)', availability: 'Latest as available', needsDocId: false, section: '-' },
    { type: 'inc20a', label: 'Declaration for Commencement of Business (INC 20A)', availability: 'Latest as available', needsDocId: false, section: '-' },
    { type: 'aoc4', label: 'Form AOC-4 (Financial Statements)', availability: 'Latest 2 Financial Years', needsDocId: true, section: 'financials / nbfc_financials' },
    { type: 'mgt7', label: 'Form MGT-7 (Annual Return)', availability: 'Latest Financial Year', needsDocId: true, section: 'shareholdings_summary' },
    { type: 'credit_rationale', label: 'Credit Rating Rationale', availability: 'Latest Credit Rating', needsDocId: true, section: 'credit_rating_rationale' },
  ],
  LLP: [
    { type: 'coi', label: 'Certificate of Incorporation (COI)', availability: 'Latest as available', needsDocId: false, section: '-' },
    { type: 'form8', label: 'LLP Form No. 8 (Financial Statements)', availability: 'Latest 2 Financial Years', needsDocId: true, section: 'financials' },
    { type: 'form11', label: 'LLP Form No. 11 (Annual Return)', availability: 'Latest Financial Year', needsDocId: true, section: 'contribution_details' },
    { type: 'credit_rationale', label: 'Credit Rating Rationale', availability: 'Latest Credit Rating', needsDocId: true, section: 'credit_rating_rationale' },
  ],
  PNP: [
    { type: 'credit_rationale', label: 'Credit Rating Rationale', availability: 'Latest Credit Rating', needsDocId: true, section: 'credit_rating_rationale' },
  ],
};

@Injectable()
export class ProbeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: ProbeCacheService,
    private readonly redis: RedisService,
    private readonly storage: S3ObjectStorageService,
    private readonly activity: ActivityLogService,
    private readonly config: AppConfigService,
    @Inject(PROBE_PORT) private readonly probe: ProbePort,
  ) {}

  async status() {
    let connection = await this.ensureConnection();
    if (this.config.probeConfigured) {
      const staleUnconfigured =
        connection.status === ApiConnectionStatus.DISABLED ||
        connection.lastError === 'API key not configured';
      const staleDailyCatalogError =
        connection.status === ApiConnectionStatus.ERROR &&
        connection.lastError !== null &&
        probeCatalogMissMessage(connection.lastError);
      if (staleUnconfigured || staleDailyCatalogError) {
        connection = await this.prisma.apiConnection.update({
          where: { id: connection.id },
          data: {
            status: ApiConnectionStatus.CONNECTED,
            lastError: staleDailyCatalogError ? connection.lastError : null,
          },
        });
      }
    }
    if (!this.config.probeConfigured) {
      if (connection.status !== ApiConnectionStatus.DISABLED) {
        await this.prisma.apiConnection.update({
          where: { id: connection.id },
          data: {
            status: ApiConnectionStatus.DISABLED,
            lastError: 'API key not configured',
          },
        });
      }
      const recordCount = await this.prisma.externalRecord.count({
        where: { connectionId: connection.id },
      });
      return {
        sourceKey: SOURCE_KEY,
        status: ApiConnectionStatus.DISABLED,
        lastSyncAt: null,
        lastError: 'API key not configured',
        recordCount,
        lastRun: null,
        pendingUpdates: [],
      };
    }
    const pendingJobs = await this.prisma.probeUpdateJob.findMany({
      where: { connectionId: connection.id, status: ProbeUpdateJobStatus.REQUESTED },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const lastRun = await this.prisma.syncRun.findFirst({
      where: { connectionId: connection.id },
      orderBy: { startedAt: 'desc' },
    });
    const recordCount = await this.prisma.externalRecord.count({
      where: { connectionId: connection.id },
    });
    return {
      sourceKey: SOURCE_KEY,
      status: connection.status,
      lastSyncAt: connection.lastSyncAt?.toISOString() ?? null,
      lastError: connection.lastError,
      environment: this.config.probeConfigured
        ? {
            baseUrl: this.config.env.PROBE_BASE_URL,
            pathPrefix: this.config.env.PROBE_PATH_PREFIX,
            reportsPrefix: this.config.env.PROBE_REPORTS_PREFIX,
            apiVersion: this.config.env.PROBE_API_VERSION,
          }
        : null,
      recordCount,
      lastRun: lastRun
        ? {
            type: lastRun.type,
            status: lastRun.status,
            startedAt: lastRun.startedAt.toISOString(),
            finishedAt: lastRun.finishedAt?.toISOString() ?? null,
            recordsCount: lastRun.recordsCount,
            error: lastRun.error,
          }
        : null,
      pendingUpdates: pendingJobs.map((job) => ({
        requestId: job.requestId,
        entityType: job.entityType,
        externalId: job.externalId,
        status: job.status,
        lastPolledAt: job.lastPolledAt?.toISOString() ?? null,
        createdAt: job.createdAt.toISOString(),
      })),
    };
  }

  async search(actor: SessionUser, query: string) {
    if (!this.config.probeConfigured) {
      throw new AppException(
        'probe_unavailable',
        'Probe API key is not configured',
        503,
      );
    }
    const queryKey = query.trim().toUpperCase().slice(0, 200);
    const entityType = ProbeEntityType.COMPANY;
    const hits = await this.readThrough(
      ProbeEndpointKey.SEARCH,
      entityType,
      queryKey,
      () => this.probe.searchEntities(query),
    );
    const hitList = Array.isArray(hits.hits)
      ? (hits.hits as Awaited<ReturnType<ProbePort['searchEntities']>>)
      : [];
    for (const hit of hitList) {
      if (hit.kind === 'COMPANY') {
        await this.linkCompany(hit.legalName, hit.identifier);
      }
    }
    await this.activity.record({
      actorId: actor.id,
      action: 'probe.fetch',
      targetType: 'probe_search',
      detail: query,
    });
    return { items: hitList };
  }

  async getEntity(
    actor: SessionUser,
    kind: ProbeEntityKind,
    identifier: string,
    options: { refresh?: boolean } = {},
  ) {
    const id = normalizeIdentifier(identifier);
    const entityType = this.toPrismaType(kind);
    const refresh = Boolean(options.refresh);
    const workflow = await this.syncEntity(kind, id, {
      forceStatus: refresh,
      forcePayload: refresh,
    });
    const dataStatus = await this.readStored(ProbeEndpointKey.DATASTATUS, entityType, id);
    const base = await this.readStored(ProbeEndpointKey.BASE, entityType, id);
    const comprehensive = await this.readStored(
      ProbeEndpointKey.COMPREHENSIVE,
      entityType,
      id,
    );
    const merged = {
      ...(asRecord(base?.payload) ?? {}),
      ...(asRecord(comprehensive?.payload) ?? {}),
    };
    const sections =
      kind === 'COMPANY'
        ? buildCompanySections(merged)
        : kind === 'LLP'
          ? buildLlpSections(merged)
          : buildPnpSections(merged);
    const pending = await this.prisma.probeUpdateJob.findFirst({
      where: {
        entityType,
        externalId: id,
        status: ProbeUpdateJobStatus.REQUESTED,
      },
      orderBy: { createdAt: 'desc' },
    });
    await this.activity.record({
      actorId: actor.id,
      action: 'probe.fetch',
      targetType: 'probe_entity',
      targetId: id,
      detail: kind,
    });
    return {
      entityType: kind,
      identifier: id,
      workflow,
      dataStatus: asRecord(dataStatus?.payload) ?? null,
      servedFromCache: workflow.reason === 'cached',
      lastFetchedAt: comprehensive?.fetchedAt.toISOString() ?? base?.fetchedAt.toISOString() ?? null,
      sourceUpdatedAt:
        comprehensive?.sourceUpdatedAt?.toISOString() ??
        extractLastUpdated(merged),
      sections,
      updateJob: pending
        ? {
            requestId: pending.requestId,
            status: pending.status,
            lastPolledAt: pending.lastPolledAt?.toISOString() ?? null,
            createdAt: pending.createdAt.toISOString(),
          }
        : workflow.requestId
          ? {
              requestId: workflow.requestId,
              status: 'REQUESTED',
              lastPolledAt: null,
              createdAt: new Date().toISOString(),
            }
          : null,
      documents: this.documentCatalog(kind, merged),
    };
  }

  async exportEntityWorkbook(
    actor: SessionUser,
    kind: ProbeEntityKind,
    identifier: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    if (kind !== 'COMPANY') {
      throw new AppException(
        'probe_export_unsupported',
        'Excel export is available for companies only',
        400,
      );
    }
    const id = normalizeIdentifier(identifier);
    const entityType = this.toPrismaType(kind);
    await this.syncEntity(kind, id, {
      forceStatus: false,
      forcePayload: false,
    });
    const base = await this.readStored(ProbeEndpointKey.BASE, entityType, id);
    const comprehensive = await this.readStored(
      ProbeEndpointKey.COMPREHENSIVE,
      entityType,
      id,
    );
    const merged = {
      ...(asRecord(base?.payload) ?? {}),
      ...(asRecord(comprehensive?.payload) ?? {}),
    };
    const exported = await buildCompanyProbeExcelBuffer(merged, id);
    await this.activity.record({
      actorId: actor.id,
      action: 'probe.export',
      targetType: 'probe_entity',
      targetId: id,
      detail: kind,
    });
    return exported;
  }

  async refresh(actor: SessionUser, kind: ProbeEntityKind, identifier: string) {
    const id = normalizeIdentifier(identifier);
    await this.invalidateEntityCaches(kind, id);
    const workflow = await this.syncEntity(kind, id, {
      forceStatus: true,
      forcePayload: true,
    });
    await this.activity.record({
      actorId: actor.id,
      action: 'probe.fetch',
      targetType: 'probe_refresh',
      targetId: id,
      detail: kind,
    });
    return workflow;
  }

  async getDirector(actor: SessionUser, dinOrPan: string) {
    const id = normalizeIdentifier(dinOrPan);
    const details = await this.readThrough(
      ProbeEndpointKey.DIRECTOR,
      ProbeEntityType.DIRECTOR,
      id,
      () => this.probe.getDirector(id),
    );
    const network = await this.readThrough(
      ProbeEndpointKey.NETWORK,
      ProbeEntityType.DIRECTOR,
      id,
      () => this.probe.getDirectorNetwork(id),
    );
    await this.activity.record({
      actorId: actor.id,
      action: 'probe.fetch',
      targetType: 'probe_director',
      targetId: id,
    });
    return {
      identifier: id,
      sections: buildDirectorSections({
        ...details,
        network: asRecord(network.network) ?? network,
      }),
    };
  }

  async documentDownloadUrl(
    actor: SessionUser,
    kind: ProbeEntityKind,
    identifier: string,
    docType: string,
    docId?: string,
  ) {
    const id = normalizeIdentifier(identifier);
    await this.ensureProbeDocumentPdf(kind, id, docType, docId);
    const params = new URLSearchParams({ type: docType });
    if (docId) {
      params.set('docId', docId);
    }
    const path = `/api/v1/integrations/probe/entities/${kind}/${encodeURIComponent(id)}/documents/download?${params.toString()}`;
    await this.activity.record({
      actorId: actor.id,
      action: 'probe.fetch',
      targetType: 'probe_document',
      targetId: id,
      detail: docType,
    });
    return {
      downloadUrl: new URL(path, this.config.env.APP_ORIGIN).href,
      expiresInSeconds: 600,
    };
  }

  async streamProbeDocument(
    kind: ProbeEntityKind,
    identifier: string,
    docType: string,
    docId?: string,
  ): Promise<{ bytes: Buffer; fileName: string }> {
    const id = normalizeIdentifier(identifier);
    const storageKey = await this.ensureProbeDocumentPdf(kind, id, docType, docId);
    const bytes = await this.storage.getObject(storageKey);
    if (bytes.length === 0) {
      throw new AppException('probe_document_failed', 'Document file is empty', 404);
    }
    return { bytes, fileName: probeDocumentFileName(id, docType) };
  }

  private async ensureProbeDocumentPdf(
    kind: ProbeEntityKind,
    id: string,
    docType: string,
    docId?: string,
  ): Promise<string> {
    const storageKey = probeDocumentStorageKey(kind, id, docType, docId);
    if (await this.storage.objectExists(storageKey)) {
      return storageKey;
    }
    const fetched = docId
      ? await this.probe.getReferenceDocumentById(kind, id, docType, docId)
      : await this.probe.getReferenceDocument(kind, id, docType);
    if (!this.isPdf(fetched)) {
      throw new AppException(
        'probe_document_failed',
        'Probe did not return a PDF for this document type. Financial documents need a doc-id from comprehensive data.',
        404,
      );
    }
    await this.storage.putObject(storageKey, fetched.bytes, 'application/pdf');
    await this.upsertRecord({
      connectionId: (await this.ensureConnection()).id,
      entityType: this.toPrismaType(kind),
      externalId: `${id}:${docType}${docId ? `:${docId}` : ''}`,
      endpointKey: ProbeEndpointKey.DOCUMENT,
      payload: { storageKey, docType, docId: docId ?? null },
      sourceUpdatedAt: null,
    });
    return storageKey;
  }

  async runDailyStatus(): Promise<number> {
    if (!this.config.probeConfigured) {
      return 0;
    }
    const locked = await this.redis.setIfNotExists(
      'probe:lock:daily',
      '1',
      3600,
    );
    if (!locked) {
      return 0;
    }
    const connection = await this.ensureConnection();
    const run = await this.prisma.syncRun.create({
      data: {
        connectionId: connection.id,
        type: SyncRunType.DAILY_STATUS,
      },
    });
    let count = 0;
    let skipped = 0;
    try {
      const tracked = await this.listTrackedEntities();
      for (const item of tracked) {
        try {
          await this.syncEntity(item.kind, item.id, {
            forceStatus: !this.config.probeSandbox,
            forcePayload: false,
          });
          count += 1;
        } catch (error) {
          if (this.isProbeDailySkippable(error)) {
            skipped += 1;
            continue;
          }
          throw error;
        }
      }
      const summary =
        skipped > 0
          ? `${skipped} identifier(s) skipped (not in Probe catalog for this environment).`
          : null;
      await this.prisma.syncRun.update({
        where: { id: run.id },
        data: {
          status: SyncRunStatus.SUCCEEDED,
          finishedAt: new Date(),
          recordsCount: count,
          error: summary,
        },
      });
      await this.prisma.apiConnection.update({
        where: { id: connection.id },
        data: {
          status: ApiConnectionStatus.CONNECTED,
          lastSyncAt: new Date(),
          lastError: skipped > 0 ? summary : null,
        },
      });
      return count;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'daily_sync_failed';
      await this.prisma.syncRun.update({
        where: { id: run.id },
        data: {
          status: SyncRunStatus.FAILED,
          finishedAt: new Date(),
          error: message,
          recordsCount: count,
        },
      });
      await this.prisma.apiConnection.update({
        where: { id: connection.id },
        data: { status: ApiConnectionStatus.ERROR, lastError: message },
      });
      throw error;
    }
  }

  async pollUpdateJobs(): Promise<number> {
    if (!this.config.probeConfigured) {
      return 0;
    }
    const locked = await this.redis.setIfNotExists('probe:lock:poll', '1', 600);
    if (!locked) {
      return 0;
    }
    const cutoff = new Date(Date.now() - UPDATE_POLL_AFTER_MS);
    const jobs = await this.prisma.probeUpdateJob.findMany({
      where: {
        status: ProbeUpdateJobStatus.REQUESTED,
        OR: [{ lastPolledAt: null }, { lastPolledAt: { lte: cutoff } }],
      },
      take: 20,
    });
    let fulfilled = 0;
    for (const job of jobs) {
      const createdAgo = Date.now() - job.createdAt.getTime();
      if (createdAgo < UPDATE_POLL_AFTER_MS) {
        continue;
      }
      const kind = this.toKind(job.entityType);
      if (!kind) {
        continue;
      }
      const result = await this.probe.getUpdateStatus(
        kind,
        job.externalId,
        job.requestId,
      );
      await this.prisma.probeUpdateJob.update({
        where: { id: job.id },
        data: { lastPolledAt: new Date(), status: result.status },
      });
      if (result.status === 'FULFILLED') {
        await this.invalidateEntityCaches(kind, job.externalId);
        await this.fetchComprehensive(kind, job.externalId, { forceRefresh: true });
        await this.fetchBase(kind, job.externalId, { forceRefresh: true });
        fulfilled += 1;
        await this.activity.record({
          action: 'probe.update.fulfilled',
          targetType: 'probe_entity',
          targetId: job.externalId,
          detail: job.requestId,
        });
      }
    }
    return fulfilled;
  }

  async syncEntity(
    kind: ProbeEntityKind,
    identifier: string,
    options: { forceStatus?: boolean; forcePayload?: boolean } = {},
  ) {
    const id = normalizeIdentifier(identifier);
    const entityType = this.toPrismaType(kind);
    const forceStatus = options.forceStatus ?? false;
    const forcePayload = options.forcePayload ?? false;
    let dataStatus: Record<string, unknown> = {};
    const skipSandboxDataStatus =
      this.config.probeSandbox && !forceStatus;
    if (!skipSandboxDataStatus) {
      try {
        dataStatus = await this.readThrough(
          ProbeEndpointKey.DATASTATUS,
          entityType,
          id,
          () => this.probe.getDataStatus(kind, id),
          { forceRefresh: forceStatus },
        );
      } catch (error) {
        if (!this.config.probeSandbox || !isProbeEnvironmentEntityMiss(error)) {
          throw error;
        }
        dataStatus = {};
      }
    }
    const lastDetails = extractLastDetailsUpdated(dataStatus);
    if (
      shouldQueueProbeComprehensiveUpdate(lastDetails, {
        sandbox: this.config.probeSandbox,
      })
    ) {
      const existing = await this.prisma.probeUpdateJob.findFirst({
        where: {
          entityType,
          externalId: id,
          status: ProbeUpdateJobStatus.REQUESTED,
        },
      });
      if (existing) {
        return {
          pending: true as const,
          requestId: existing.requestId,
          reason: 'update_in_progress' as const,
        };
      }
      const { requestId } = await this.probe.updateComprehensive(kind, id);
      const connection = await this.ensureConnection();
      await this.prisma.probeUpdateJob.create({
        data: {
          connectionId: connection.id,
          entityType,
          externalId: id,
          requestId,
          lastPolledAt: new Date(),
        },
      });
      await this.activity.record({
        action: 'probe.update.requested',
        targetType: 'probe_entity',
        targetId: id,
        detail: requestId,
      });
      return {
        pending: true as const,
        requestId,
        reason: 'update_requested' as const,
      };
    }

    if (!forcePayload) {
      const baseStored = await this.readStored(ProbeEndpointKey.BASE, entityType, id);
      const comprehensiveStored = await this.readStored(
        ProbeEndpointKey.COMPREHENSIVE,
        entityType,
        id,
      );
      const baseFresh =
        baseStored && this.isStoredFresh(baseStored, ProbeEndpointKey.BASE);
      const comprehensiveFresh =
        comprehensiveStored &&
        this.isStoredFresh(comprehensiveStored, ProbeEndpointKey.COMPREHENSIVE);
      const serveComprehensiveFromDb =
        comprehensiveStored &&
        (comprehensiveFresh ||
          (this.config.probeSandbox && !forcePayload));
      if (baseFresh && serveComprehensiveFromDb) {
        await this.cache.setJson(
          ProbeEndpointKey.BASE,
          entityType,
          id,
          asRecord(baseStored.payload) ?? {},
        );
        await this.cache.setJson(
          ProbeEndpointKey.COMPREHENSIVE,
          entityType,
          id,
          asRecord(comprehensiveStored.payload) ?? {},
        );
        return {
          pending: false as const,
          requestId: null,
          reason: 'cached' as const,
        };
      }
      if (this.config.probeSandbox && baseFresh && !comprehensiveStored) {
        await this.cache.setJson(
          ProbeEndpointKey.BASE,
          entityType,
          id,
          asRecord(baseStored.payload) ?? {},
        );
        return {
          pending: false as const,
          requestId: null,
          reason: 'cached' as const,
        };
      }
    }

    await this.fetchBase(kind, id, { forceRefresh: forcePayload });
    if (this.config.probeSandbox) {
      try {
        await this.fetchComprehensive(kind, id, { forceRefresh: forcePayload });
      } catch (error) {
        if (!isProbeEnvironmentEntityMiss(error)) {
          throw error;
        }
      }
    } else {
      await this.fetchComprehensive(kind, id, { forceRefresh: forcePayload });
    }
    return { pending: false as const, requestId: null, reason: 'fresh' as const };
  }

  private async fetchBase(
    kind: ProbeEntityKind,
    id: string,
    options: { forceRefresh?: boolean } = {},
  ) {
    const entityType = this.toPrismaType(kind);
    return this.readThrough(
      ProbeEndpointKey.BASE,
      entityType,
      id,
      () => this.probe.getBaseDetails(kind, id),
      options,
    );
  }

  private async fetchComprehensive(
    kind: ProbeEntityKind,
    id: string,
    options: { forceRefresh?: boolean } = {},
  ) {
    const entityType = this.toPrismaType(kind);
    const payload = await this.readThrough(
      ProbeEndpointKey.COMPREHENSIVE,
      entityType,
      id,
      () => this.probe.getComprehensiveDetails(kind, id),
      options,
    );
    if (kind === 'COMPANY') {
      const company = asRecord(payload.company) ?? payload;
      const cin = pickString(company, ['cin']);
      const name = pickString(company, ['legal_name']);
      if (cin && name) {
        await this.linkCompany(name, cin);
      }
    }
    return payload;
  }

  private probeTtlHours(): number {
    return this.config.env.PROBE_CACHE_TTL_HOURS;
  }

  private isStoredFresh(
    stored: { fetchedAt: Date },
    endpoint: ProbeEndpointKey,
  ): boolean {
    return isProbeRecordFresh(stored.fetchedAt, endpoint, this.probeTtlHours());
  }

  private async invalidateEntityCaches(
    kind: ProbeEntityKind,
    id: string,
  ): Promise<void> {
    const entityType = this.toPrismaType(kind);
    const endpoints = [
      ProbeEndpointKey.DATASTATUS,
      ProbeEndpointKey.BASE,
      ProbeEndpointKey.COMPREHENSIVE,
    ];
    await Promise.all(
      endpoints.map((endpoint) => this.cache.invalidate(endpoint, entityType, id)),
    );
  }

  private async readThrough(
    endpoint: ProbeEndpointKey,
    entityType: ProbeEntityType,
    id: string,
    loader: () => Promise<Record<string, unknown>>,
    options: { forceRefresh?: boolean } = {},
  ): Promise<Record<string, unknown>> {
    const forceRefresh = options.forceRefresh ?? false;
    if (!forceRefresh) {
      const cached = await this.cache.getJson<Record<string, unknown>>(
        endpoint,
        entityType,
        id,
      );
      if (cached) {
        return cached;
      }
      const stored = await this.readStored(endpoint, entityType, id);
      if (stored && this.isStoredFresh(stored, endpoint)) {
        const payload = asRecord(stored.payload) ?? {};
        await this.cache.setJson(endpoint, entityType, id, payload);
        return payload;
      }
    }
    const raw = await loader();
    const payload =
      endpoint === ProbeEndpointKey.SEARCH
        ? { hits: raw }
        : raw;
    const connection = await this.ensureConnection();
    await this.upsertRecord({
      connectionId: connection.id,
      entityType,
      externalId: id,
      endpointKey: endpoint,
      payload,
      sourceUpdatedAt:
        endpoint === ProbeEndpointKey.SEARCH
          ? null
          : parseProbeDate(
              extractLastUpdated(payload) ?? extractLastDetailsUpdated(payload),
            ),
    });
    await this.cache.setJson(endpoint, entityType, id, payload);
    if (endpoint === ProbeEndpointKey.SEARCH) {
      return payload;
    }
    return raw;
  }

  private async readStored(
    endpoint: ProbeEndpointKey,
    entityType: ProbeEntityType,
    id: string,
  ) {
    return this.prisma.externalRecord.findUnique({
      where: {
        endpointKey_entityType_externalId: {
          endpointKey: endpoint,
          entityType,
          externalId: id,
        },
      },
    });
  }

  private async upsertRecord(input: {
    connectionId: string;
    entityType: ProbeEntityType;
    externalId: string;
    endpointKey: ProbeEndpointKey;
    payload: unknown;
    sourceUpdatedAt: Date | null;
  }) {
    const companyId =
      input.entityType === ProbeEntityType.COMPANY
        ? ((
            await this.prisma.company.findUnique({
              where: { cin: input.externalId },
              select: { id: true },
            })
          )?.id ?? null)
        : null;
    await this.prisma.externalRecord.upsert({
      where: {
        endpointKey_entityType_externalId: {
          endpointKey: input.endpointKey,
          entityType: input.entityType,
          externalId: input.externalId,
        },
      },
      create: {
        connectionId: input.connectionId,
        companyId,
        entityType: input.entityType,
        externalId: input.externalId,
        endpointKey: input.endpointKey,
        payload: input.payload as Prisma.InputJsonValue,
        sourceUpdatedAt: input.sourceUpdatedAt,
      },
      update: {
        payload: input.payload as Prisma.InputJsonValue,
        fetchedAt: new Date(),
        sourceUpdatedAt: input.sourceUpdatedAt,
        companyId,
      },
    });
  }

  private async linkCompany(name: string, cin: string) {
    const identifier = normalizeIdentifier(cin);
    const existing = await this.prisma.company.findUnique({
      where: { cin: identifier },
    });
    if (existing) {
      return existing;
    }
    const normalizedName = normalizeCompanyName(name);
    const byName = await this.prisma.company.findUnique({
      where: { normalizedName },
    });
    if (byName) {
      if (!byName.cin) {
        return this.prisma.company.update({
          where: { id: byName.id },
          data: { cin: identifier },
        });
      }
      return byName;
    }
    return this.prisma.company.create({
      data: {
        name: name.trim(),
        normalizedName,
        cin: identifier,
      },
    });
  }

  private async listTrackedEntities(): Promise<
    { kind: ProbeEntityKind; id: string }[]
  > {
    const records = await this.prisma.externalRecord.findMany({
      where: {
        entityType: {
          in: [ProbeEntityType.COMPANY, ProbeEntityType.LLP, ProbeEntityType.PNP],
        },
        endpointKey: { not: ProbeEndpointKey.SEARCH },
      },
      distinct: ['entityType', 'externalId'],
      select: { entityType: true, externalId: true },
    });
    const companies = await this.prisma.company.findMany({
      where: { cin: { not: null } },
      select: { cin: true },
    });
    const seen = new Set<string>();
    const out: { kind: ProbeEntityKind; id: string }[] = [];
    for (const row of records) {
      const kind = this.toKind(row.entityType);
      if (!kind) {
        continue;
      }
      if (!isProbeTrackableIdentifier(kind, row.externalId)) {
        continue;
      }
      const key = `${kind}:${row.externalId}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push({ kind, id: row.externalId });
    }
    for (const company of companies) {
      if (!company.cin) {
        continue;
      }
      if (!isProbeTrackableIdentifier('COMPANY', company.cin)) {
        continue;
      }
      const key = `COMPANY:${company.cin}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push({ kind: 'COMPANY', id: company.cin });
    }
    return out;
  }

  private isProbeDailySkippable(error: unknown): boolean {
    if (isProbeEnvironmentEntityMiss(error)) {
      return true;
    }
    if (error instanceof AppException && error.code === 'probe_bad_request') {
      return this.config.probeSandbox;
    }
    const message = error instanceof Error ? error.message : '';
    return probeCatalogMissMessage(message);
  }

  private async ensureConnection() {
    return this.prisma.apiConnection.upsert({
      where: { sourceKey: SOURCE_KEY },
      create: { sourceKey: SOURCE_KEY, status: ApiConnectionStatus.DISABLED },
      update: {},
    });
  }

  private documentCatalog(kind: ProbeEntityKind, payload: Record<string, unknown>) {
    return DOCUMENT_CATALOG[kind].map((item) => ({
      ...item,
      docIds: item.needsDocId
        ? probeDocumentIdsForCatalog(payload, item.type)
        : [],
    }));
  }

  private isPdf(value: unknown): value is ProbePdfResult {
    return Boolean(
      value &&
        typeof value === 'object' &&
        Buffer.isBuffer((value as ProbePdfResult).bytes),
    );
  }

  private toPrismaType(kind: ProbeEntityKind): ProbeEntityType {
    return ProbeEntityType[kind];
  }

  private toKind(type: ProbeEntityType): ProbeEntityKind | null {
    if (type === ProbeEntityType.DIRECTOR) {
      return null;
    }
    return type;
  }
}

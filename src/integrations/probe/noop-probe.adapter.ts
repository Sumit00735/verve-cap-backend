import { Injectable } from '@nestjs/common';
import { AppException } from '../../core/errors/app.exception';
import type { ProbePort } from './probe.port';
import type { ProbeEntityKind, ProbeSearchHit } from './probe.types';

@Injectable()
export class NoopProbeAdapter implements ProbePort {
  searchEntities(): Promise<ProbeSearchHit[]> {
    return Promise.resolve([]);
  }

  getDataStatus(): Promise<Record<string, unknown>> {
    return Promise.reject(this.unconfigured());
  }

  getBaseDetails(): Promise<Record<string, unknown>> {
    return Promise.reject(this.unconfigured());
  }

  getComprehensiveDetails(): Promise<Record<string, unknown>> {
    return Promise.reject(this.unconfigured());
  }

  updateComprehensive(): Promise<{ requestId: string }> {
    return Promise.reject(this.unconfigured());
  }

  getUpdateStatus(): Promise<{ status: 'REQUESTED' | 'FULFILLED' | 'CANCELLED' }> {
    return Promise.reject(this.unconfigured());
  }

  getDirector(): Promise<Record<string, unknown>> {
    return Promise.reject(this.unconfigured());
  }

  getDirectorNetwork(): Promise<Record<string, unknown>> {
    return Promise.reject(this.unconfigured());
  }

  getReferenceDocument(): Promise<Record<string, unknown>> {
    return Promise.reject(this.unconfigured());
  }

  getReferenceDocumentById(
    _kind: ProbeEntityKind,
    _identifier: string,
    _docType: string,
    _docId: string,
  ) {
    return Promise.reject(this.unconfigured());
  }

  private unconfigured() {
    return new AppException(
      'probe_unconfigured',
      'Probe API is not configured',
      503,
    );
  }
}

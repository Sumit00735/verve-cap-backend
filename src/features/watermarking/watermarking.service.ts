import { Injectable } from '@nestjs/common';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { S3ObjectStorageService } from '../../core/storage/s3-object-storage.service';
import {
  stampDocument,
  supportsWatermark,
  watermarkDayKey,
  watermarkLabel,
  watermarkStorageKey,
} from './watermark-stamp';

const MAX_WATERMARK_BYTES = 25_000_000;

@Injectable()
export class WatermarkingService {
  constructor(private readonly storage: S3ObjectStorageService) {}

  canStamp(mimeType: string | undefined | null): boolean {
    return Boolean(mimeType && supportsWatermark(mimeType));
  }

  async signedWatermarkedUrl(params: {
    actor: SessionUser;
    storageKey: string;
    mimeType: string;
    versionId: string;
    kind: 'preview' | 'download';
    at?: Date;
  }): Promise<{
    url: string;
    expiresInSeconds: number;
    mimeType: string;
    watermarked: true;
  }> {
    if (!this.canStamp(params.mimeType)) {
      throw new AppException(
        'unsupported_media',
        'This file type cannot be watermarked for investors',
        400,
      );
    }
    const at = params.at ?? new Date();
    const key = watermarkStorageKey({
      versionId: params.versionId,
      userId: params.actor.id,
      kind: params.kind,
      dayKey: watermarkDayKey(at),
    });
    const exists = await this.storage.objectExists(key);
    if (!exists) {
      const original = await this.storage.getObject(params.storageKey);
      if (original.length === 0 || original.length > MAX_WATERMARK_BYTES) {
        throw new AppException(
          'unsupported_media',
          'This file cannot be watermarked',
          400,
        );
      }
      let stamped: Buffer;
      try {
        stamped = await stampDocument({
          bytes: original,
          mimeType: params.mimeType,
          label: watermarkLabel(params.actor.name, params.actor.email, at),
          firstPageOnly: params.kind === 'preview',
        });
      } catch {
        throw new AppException(
          'unsupported_media',
          'This file cannot be watermarked',
          400,
        );
      }
      await this.storage.putObject(key, stamped, 'application/pdf');
    }
    const signed = await this.storage.createDownloadUrl(key);
    return {
      url: signed.downloadUrl,
      expiresInSeconds: signed.expiresInSeconds,
      mimeType: 'application/pdf',
      watermarked: true,
    };
  }
}

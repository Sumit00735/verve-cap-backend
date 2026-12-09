import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { AppConfigService } from '../config/config.service';

@Injectable()
export class S3ObjectStorageService implements OnModuleInit {
  private client!: S3Client;
  private bucket!: string;

  constructor(private readonly config: AppConfigService) {}

  async onModuleInit(): Promise<void> {
    const s3 = this.config.s3Config;
    this.bucket = s3.bucket;
    this.client = new S3Client({
      region: s3.region,
      endpoint: s3.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: s3.accessKey,
        secretAccessKey: s3.secretKey,
      },
    });
    if (this.config.nodeEnv === 'test') {
      return;
    }
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client.send(
        new CreateBucketCommand({ Bucket: this.bucket }),
      );
    }
  }

  async createUploadUrl(
    storageKey: string,
    mimeType: string,
    sizeBytes: number,
  ): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
    const expiresInSeconds = 900;
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ContentType: mimeType,
      ContentLength: sizeBytes,
    });
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: expiresInSeconds,
    });
    return { uploadUrl, expiresInSeconds };
  }

  async createDownloadUrl(
    storageKey: string,
  ): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
    const expiresInSeconds = 300;
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
    });
    const downloadUrl = await getSignedUrl(this.client, command, {
      expiresIn: expiresInSeconds,
    });
    return { downloadUrl, expiresInSeconds };
  }

  async getObject(storageKey: string): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      }),
    );
    const body = result.Body;
    if (!body) {
      return Buffer.alloc(0);
    }
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<Buffer>) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async putObject(
    storageKey: string,
    body: Buffer,
    contentType: string,
  ): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async objectExists(storageKey: string): Promise<boolean> {
    try {
      await this.headObject(storageKey);
      return true;
    } catch {
      return false;
    }
  }

  async headObject(
    storageKey: string,
  ): Promise<{ sizeBytes: number; contentType: string | undefined }> {
    const result = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: storageKey }),
    );
    return {
      sizeBytes: result.ContentLength ?? 0,
      contentType: result.ContentType,
    };
  }

  async readObjectHead(storageKey: string, length: number): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Range: `bytes=0-${Math.max(0, length - 1)}`,
      }),
    );
    const body = result.Body;
    if (!body) {
      return Buffer.alloc(0);
    }
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<Buffer>) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}
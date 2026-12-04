import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { AppException } from '../../core/errors/app.exception';
import { Feature } from '../../core/features/feature.decorator';
import { DocumentsService } from './documents.service';
import { completeUploadSchema } from './dto/complete-upload.dto';
import { createFolderSchema } from './dto/create-folder.dto';
import { initUploadSchema } from './dto/init-upload.dto';
import { initVersionUploadSchema } from './dto/init-version-upload.dto';

const listDocumentsSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().uuid().optional(),
    folderId: z.string().uuid().optional(),
    requestId: z.string().uuid().optional(),
  })
  .strict();

const inboxSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().uuid().optional(),
    matterId: z.string().uuid().optional(),
  })
  .strict();

function requireActor(actor: SessionUser | undefined): SessionUser {
  if (!actor) {
    throw new AppException('unauthorized', 'Sign in required', 401);
  }
  return actor;
}

@Feature('documents')
@Controller('matters/:matterId/folders')
@UseGuards(AuthGuard, ActiveGuard)
export class FoldersController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.documents.listFolders(requireActor(actor), matterId);
  }

  @Post()
  create(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
  ) {
    const parsed = createFolderSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid folder', 400);
    }
    return this.documents.createFolder(requireActor(actor), matterId, parsed.data);
  }
}

@Feature('documents')
@Controller('matters/:matterId/documents')
@UseGuards(AuthGuard, ActiveGuard)
export class MatterDocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = listDocumentsSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid query', 400);
    }
    return this.documents.listDocuments(requireActor(actor), matterId, parsed.data);
  }

  @Post('init-upload')
  initUpload(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
  ) {
    const parsed = initUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid upload', 400);
    }
    return this.documents.initUpload(requireActor(actor), matterId, parsed.data);
  }

  @Get(':documentId')
  get(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.documents.getDocument(requireActor(actor), matterId, documentId);
  }

  @Post(':documentId/init-version')
  initVersion(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
    @Body() body: unknown,
  ) {
    const parsed = initVersionUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid upload', 400);
    }
    return this.documents.initVersionUpload(
      requireActor(actor),
      matterId,
      documentId,
      parsed.data,
    );
  }

  @Post(':documentId/complete-upload')
  complete(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
    @Body() body: unknown,
  ) {
    const parsed = completeUploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid upload', 400);
    }
    return this.documents.completeUpload(
      requireActor(actor),
      matterId,
      documentId,
      parsed.data,
    );
  }

  @Get(':documentId/download-url')
  downloadUrl(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
    @Query('versionId') versionId?: string,
  ) {
    return this.documents.downloadUrl(
      requireActor(actor),
      matterId,
      documentId,
      versionId,
    );
  }
}

@Feature('documents')
@Controller('documents')
@UseGuards(AuthGuard, ActiveGuard)
export class DocumentsInboxController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  inbox(
    @CurrentUser() actor: SessionUser | undefined,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = inboxSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid query', 400);
    }
    return this.documents.inbox(requireActor(actor), parsed.data);
  }
}
import {
  Body,
  Controller,
  Get,
  Param,
  Put,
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
import { setFolderGrantsSchema } from './dto/folder-grants.dto';
import { DealRoomService } from './deal-room.service';

const listDocsSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: z.string().uuid().optional(),
    folderId: z.string().uuid().optional(),
  })
  .strict();

function requireActor(actor: SessionUser | undefined): SessionUser {
  if (!actor) {
    throw new AppException('unauthorized', 'Sign in required', 401);
  }
  return actor;
}

@Feature('deal-room')
@Controller('deal-room')
@UseGuards(AuthGuard, ActiveGuard)
export class DealRoomController {
  constructor(private readonly rooms: DealRoomService) {}

  @Get('matters')
  list(@CurrentUser() actor: SessionUser | undefined) {
    return this.rooms.listRooms(requireActor(actor));
  }

  @Get('matters/:matterId')
  overview(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.rooms.overview(requireActor(actor), matterId);
  }

  @Get('matters/:matterId/folders')
  folders(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.rooms.listFolders(requireActor(actor), matterId);
  }

  @Get('matters/:matterId/documents')
  documents(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = listDocsSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid query', 400);
    }
    return this.rooms.listDocuments(requireActor(actor), matterId, parsed.data);
  }

  @Get('matters/:matterId/documents/:documentId/preview-url')
  preview(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.rooms.previewUrl(requireActor(actor), matterId, documentId);
  }

  @Get('matters/:matterId/documents/:documentId/download-url')
  download(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.rooms.downloadUrl(requireActor(actor), matterId, documentId);
  }

  @Get('matters/:matterId/grants')
  grants(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.rooms.listGrants(requireActor(actor), matterId);
  }

  @Put('matters/:matterId/grants')
  setGrants(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
  ) {
    const parsed = setFolderGrantsSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid grants', 400);
    }
    return this.rooms.setGrants(requireActor(actor), matterId, parsed.data);
  }

  @Get('matters/:matterId/activity')
  activity(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.rooms.activity(requireActor(actor), matterId);
  }
}

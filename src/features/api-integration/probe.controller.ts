import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { z } from 'zod';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { AppException } from '../../core/errors/app.exception';
import { Feature } from '../../core/features/feature.decorator';
import type { ProbeEntityKind } from '../../integrations/probe/probe.types';
import { ProbeService } from './probe.service';

const kindSchema = z.enum(['COMPANY', 'LLP', 'PNP']);
const searchSchema = z
  .object({
    q: z.string().trim().min(2).max(200),
  })
  .strict();
const docQuerySchema = z
  .object({
    type: z.string().trim().min(2).max(40),
    docId: z.string().trim().min(1).max(512).optional(),
  })
  .strict();

function requireActor(actor: SessionUser | undefined): SessionUser {
  if (!actor) {
    throw new AppException('unauthorized', 'Sign in required', 401);
  }
  return actor;
}

function parseKind(raw: string): ProbeEntityKind {
  const parsed = kindSchema.safeParse(raw.toUpperCase());
  if (!parsed.success) {
    throw new AppException('bad_request', 'Invalid entity type', 400);
  }
  return parsed.data;
}

@Feature('api-integration')
@Controller('integrations/probe')
@UseGuards(AuthGuard, ActiveGuard)
export class ProbeController {
  constructor(private readonly probe: ProbeService) {}

  @Get('status')
  status() {
    return this.probe.status();
  }

  @Get('search')
  search(
    @CurrentUser() actor: SessionUser | undefined,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = searchSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Enter at least 2 characters', 400);
    }
    return this.probe.search(requireActor(actor), parsed.data.q);
  }

  @Get('directors/:dinOrPan')
  director(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('dinOrPan') dinOrPan: string,
  ) {
    return this.probe.getDirector(requireActor(actor), dinOrPan);
  }

  @Get('entities/:type/:id')
  entity(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('type') type: string,
    @Param('id') id: string,
  ) {
    return this.probe.getEntity(requireActor(actor), parseKind(type), id);
  }

  @Post('entities/:type/:id/refresh')
  refresh(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('type') type: string,
    @Param('id') id: string,
  ) {
    return this.probe.refresh(requireActor(actor), parseKind(type), id);
  }

  @Get('entities/:type/:id/export')
  async exportWorkbook(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('type') type: string,
    @Param('id') id: string,
    @Res() reply: FastifyReply,
  ) {
    const kind = parseKind(type);
    const { buffer, fileName } = await this.probe.exportEntityWorkbook(
      requireActor(actor),
      kind,
      id,
    );
    await reply
      .header(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      )
      .header('Content-Disposition', `attachment; filename="${fileName}"`)
      .send(buffer);
  }

  @Get('entities/:type/:id/documents/download')
  async downloadDocument(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('type') type: string,
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @Res() reply: FastifyReply,
  ) {
    const parsed = docQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Document type is required', 400);
    }
    requireActor(actor);
    const { bytes, fileName } = await this.probe.streamProbeDocument(
      parseKind(type),
      id,
      parsed.data.type,
      parsed.data.docId,
    );
    await reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${fileName}"`)
      .send(bytes);
  }

  @Get('entities/:type/:id/documents')
  documents(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('type') type: string,
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = docQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Document type is required', 400);
    }
    return this.probe.documentDownloadUrl(
      requireActor(actor),
      parseKind(type),
      id,
      parsed.data.type,
      parsed.data.docId,
    );
  }
}

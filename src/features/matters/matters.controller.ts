import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { createMatterSchema } from './dto/create-matter.dto';
import { updateMatterSchema } from './dto/update-matter.dto';
import { MattersService } from './matters.service';

const listSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().uuid().optional(),
    q: z.string().trim().max(120).optional(),
    status: z
      .enum(['DRAFT', 'ACTIVE', 'UNDER_REVIEW', 'COMPLETED', 'ARCHIVED'])
      .optional(),
  })
  .strict();

@Feature('matters')
@Controller('matters')
@UseGuards(AuthGuard, ActiveGuard)
export class MattersController {
  constructor(private readonly matters: MattersService) {}

  @Get()
  async list(
    @CurrentUser() actor: SessionUser | undefined,
    @Query() query: Record<string, unknown>,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    const parsed = listSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid query', 400);
    }
    return this.matters.list(actor, parsed.data);
  }

  @Post()
  async create(
    @CurrentUser() actor: SessionUser | undefined,
    @Body() body: unknown,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    const parsed = createMatterSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid matter', 400);
    }
    return this.matters.create(actor, parsed.data);
  }

  @Get(':id')
  async get(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('id') matterId: string,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    return this.matters.getById(actor, matterId);
  }

  @Patch(':id')
  async update(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('id') matterId: string,
    @Body() body: unknown,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    const parsed = updateMatterSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid matter', 400);
    }
    return this.matters.update(actor, matterId, parsed.data);
  }
}
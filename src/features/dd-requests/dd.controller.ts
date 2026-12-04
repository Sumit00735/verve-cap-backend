import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { DdRequestStatus } from '@prisma/client';
import { z } from 'zod';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { AppException } from '../../core/errors/app.exception';
import { Feature } from '../../core/features/feature.decorator';
import { DdService } from './dd.service';
import { createDdCommentSchema } from './dto/create-dd-comment.dto';
import { createDdListSchema } from './dto/create-dd-list.dto';
import { createDdRequestSchema } from './dto/create-dd-request.dto';
import { updateDdListSchema } from './dto/update-dd-list.dto';
import { updateDdRequestSchema } from './dto/update-dd-request.dto';

const listRequestsSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().uuid().optional(),
    listId: z.string().uuid().optional(),
    status: z.nativeEnum(DdRequestStatus).optional(),
    category: z.string().max(120).optional(),
  })
  .strict();

const inboxSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().uuid().optional(),
    matterId: z.string().uuid().optional(),
    status: z.nativeEnum(DdRequestStatus).optional(),
    assignedToMe: z
      .union([z.literal('true'), z.literal('false'), z.boolean()])
      .optional()
      .transform((value) => value === true || value === 'true'),
  })
  .strict();

function requireActor(actor: SessionUser | undefined): SessionUser {
  if (!actor) {
    throw new AppException('unauthorized', 'Sign in required', 401);
  }
  return actor;
}

@Feature('dd-requests')
@Controller('matters/:matterId/dd/lists')
@UseGuards(AuthGuard, ActiveGuard)
export class DdListsController {
  constructor(private readonly dd: DdService) {}

  @Get()
  list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.dd.listLists(requireActor(actor), matterId);
  }

  @Post()
  create(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
  ) {
    const parsed = createDdListSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid list', 400);
    }
    return this.dd.createList(requireActor(actor), matterId, parsed.data);
  }

  @Patch(':listId')
  update(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('listId') listId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateDdListSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid list', 400);
    }
    return this.dd.updateList(requireActor(actor), matterId, listId, parsed.data);
  }

  @Delete(':listId')
  remove(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('listId') listId: string,
  ) {
    return this.dd.deleteList(requireActor(actor), matterId, listId);
  }
}

@Feature('dd-requests')
@Controller('matters/:matterId/dd/requests')
@UseGuards(AuthGuard, ActiveGuard)
export class DdMatterRequestsController {
  constructor(private readonly dd: DdService) {}

  @Get()
  list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = listRequestsSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid query', 400);
    }
    return this.dd.listRequests(requireActor(actor), matterId, parsed.data);
  }

  @Post()
  create(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
  ) {
    const parsed = createDdRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid request', 400);
    }
    return this.dd.createRequest(requireActor(actor), matterId, parsed.data);
  }

  @Get(':requestId')
  get(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('requestId') requestId: string,
  ) {
    return this.dd.getRequest(requireActor(actor), matterId, requestId);
  }

  @Patch(':requestId')
  update(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('requestId') requestId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateDdRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid request', 400);
    }
    return this.dd.updateRequest(
      requireActor(actor),
      matterId,
      requestId,
      parsed.data,
    );
  }
}

@Feature('dd-requests')
@Controller('matters/:matterId/dd')
@UseGuards(AuthGuard, ActiveGuard)
export class DdProgressController {
  constructor(private readonly dd: DdService) {}

  @Get('progress')
  progress(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.dd.progress(requireActor(actor), matterId);
  }
}

@Feature('dd-requests')
@Controller('matters/:matterId/dd/requests/:requestId/comments')
@UseGuards(AuthGuard, ActiveGuard)
export class DdCommentsController {
  constructor(private readonly dd: DdService) {}

  @Get()
  list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('requestId') requestId: string,
  ) {
    return this.dd.listComments(requireActor(actor), matterId, requestId);
  }

  @Post()
  create(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('requestId') requestId: string,
    @Body() body: unknown,
  ) {
    const parsed = createDdCommentSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid comment', 400);
    }
    return this.dd.addComment(
      requireActor(actor),
      matterId,
      requestId,
      parsed.data,
    );
  }
}

@Feature('dd-requests')
@Controller('dd/requests')
@UseGuards(AuthGuard, ActiveGuard)
export class DdInboxController {
  constructor(private readonly dd: DdService) {}

  @Get()
  inbox(
    @CurrentUser() actor: SessionUser | undefined,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = inboxSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid query', 400);
    }
    return this.dd.inbox(requireActor(actor), parsed.data);
  }
}
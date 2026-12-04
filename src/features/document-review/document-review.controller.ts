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
import { DocumentReviewService } from './document-review.service';
import { createDocumentReviewSchema } from './dto/create-document-review.dto';

const queueSchema = z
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

@Feature('document-review')
@Controller('review/documents')
@UseGuards(AuthGuard, ActiveGuard)
export class ReviewQueueController {
  constructor(private readonly reviews: DocumentReviewService) {}

  @Get()
  queue(
    @CurrentUser() actor: SessionUser | undefined,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = queueSchema.safeParse(query);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid query', 400);
    }
    return this.reviews.reviewQueue(requireActor(actor), parsed.data);
  }
}

@Feature('document-review')
@Controller('matters/:matterId/documents/:documentId/reviews')
@UseGuards(AuthGuard, ActiveGuard)
export class DocumentReviewsController {
  constructor(private readonly reviews: DocumentReviewService) {}

  @Get()
  list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.reviews.listReviews(requireActor(actor), matterId, documentId);
  }

  @Post()
  create(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('documentId') documentId: string,
    @Body() body: unknown,
  ) {
    const parsed = createDocumentReviewSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid review', 400);
    }
    return this.reviews.createReview(
      requireActor(actor),
      matterId,
      documentId,
      parsed.data,
    );
  }
}
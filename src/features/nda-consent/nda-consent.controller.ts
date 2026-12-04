import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { AppException } from '../../core/errors/app.exception';
import { Feature } from '../../core/features/feature.decorator';
import { acceptNdaSchema } from './dto/accept-nda.dto';
import { NdaConsentService } from './nda-consent.service';

function requireActor(actor: SessionUser | undefined): SessionUser {
  if (!actor) {
    throw new AppException('unauthorized', 'Sign in required', 401);
  }
  return actor;
}

@Feature('nda-consent')
@Controller('matters/:matterId/nda')
@UseGuards(AuthGuard, ActiveGuard)
export class MatterNdaController {
  constructor(private readonly nda: NdaConsentService) {}

  @Get()
  status(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.nda.getStatus(requireActor(actor), matterId);
  }

  @Post('accept')
  accept(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ) {
    const parsed = acceptNdaSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid acceptance', 400);
    }
    return this.nda.accept(requireActor(actor), matterId, parsed.data, request);
  }
}
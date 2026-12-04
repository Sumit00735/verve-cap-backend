import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { AppException } from '../../core/errors/app.exception';
import { Feature } from '../../core/features/feature.decorator';
import { createInvitationSchema } from './dto/create-invitation.dto';
import {
  invitationTokenSchema,
  verifyInvitationOtpSchema,
} from './dto/public-invitation.dto';
import { InvestorInvitesService } from './investor-invites.service';

function requireActor(actor: SessionUser | undefined): SessionUser {
  if (!actor) {
    throw new AppException('unauthorized', 'Sign in required', 401);
  }
  return actor;
}

@Feature('investor-invites')
@Controller('matters/:matterId/invitations')
@UseGuards(AuthGuard, ActiveGuard)
export class MatterInvitationsController {
  constructor(private readonly invites: InvestorInvitesService) {}

  @Get()
  list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    return this.invites.listForMatter(requireActor(actor), matterId);
  }

  @Post()
  create(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
  ) {
    const parsed = createInvitationSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid invitation', 400);
    }
    return this.invites.create(requireActor(actor), matterId, parsed.data);
  }

  @Post(':invitationId/revoke')
  revoke(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('invitationId') invitationId: string,
  ) {
    return this.invites.revoke(requireActor(actor), matterId, invitationId);
  }
}

@Feature('investor-invites')
@Controller('invitations/public')
export class PublicInvitationsController {
  constructor(private readonly invites: InvestorInvitesService) {}

  @Post('preview')
  preview(@Body() body: unknown) {
    const parsed = invitationTokenSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid token', 400);
    }
    return this.invites.preview(parsed.data.token);
  }

  @Post('request-otp')
  requestOtp(@Body() body: unknown) {
    const parsed = invitationTokenSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid token', 400);
    }
    return this.invites.requestOtp(parsed.data.token);
  }

  @Post('verify')
  verify(@Body() body: unknown) {
    const parsed = verifyInvitationOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid verification', 400);
    }
    return this.invites.verifyOtp(parsed.data.token, parsed.data.code);
  }
}
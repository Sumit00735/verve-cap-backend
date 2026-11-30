import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { Feature } from '../../core/features/feature.decorator';
import { AppException } from '../../core/errors/app.exception';
import { changePasswordSchema } from './dto/change-password.dto';
import { PasswordResetService } from './password-reset.service';

const forgotSchema = z.object({ email: z.string().email() }).strict();
const resetSchema = z
  .object({
    token: z.string().min(10),
    password: z.string().min(12).max(128),
  })
  .strict();

@Feature('password-reset')
@Controller('auth')
export class PasswordResetController {
  constructor(private readonly reset: PasswordResetService) {}

  @Post('forgot-password')
  async forgot(@Body() body: unknown) {
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid request', 400);
    }
    return this.reset.requestReset(parsed.data.email.toLowerCase());
  }

  @Post('reset-password')
  async resetPassword(@Body() body: unknown) {
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid request', 400);
    }
    return this.reset.resetPassword(parsed.data);
  }

  @Post('change-password')
  @UseGuards(AuthGuard, ActiveGuard)
  async changePassword(
    @CurrentUser() user: SessionUser | undefined,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ) {
    if (!user) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid request', 400);
    }
    return this.reset.changePassword(user, parsed.data, request);
  }
}

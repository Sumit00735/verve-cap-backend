import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { AuthGuard } from '../../core/auth/auth.guard';
import { Feature } from '../../core/features/feature.decorator';
import { AppException } from '../../core/errors/app.exception';
import { AuthSessionsService } from './auth-sessions.service';
import { loginSchema } from './dto/login.dto';

@Feature('auth-sessions')
@Controller('auth')
export class AuthSessionsController {
  constructor(private readonly auth: AuthSessionsService) {}

  @Post('login')
  async login(
    @Body() body: unknown,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid login', 400);
    }
    const clientIp = request.ip ?? 'unknown';
    return this.auth.login(parsed.data, reply, clientIp);
  }

  @Post('logout')
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.auth.logout(request, reply);
  }

  @Post('refresh')
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.auth.refresh(request, reply);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@Req() request: FastifyRequest) {
    const result = await this.auth.me(request);
    if (!result) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    return result;
  }

  @Post('stop-impersonation')
  @UseGuards(AuthGuard)
  async stopImpersonation(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.auth.stopImpersonation(request, reply);
  }
}

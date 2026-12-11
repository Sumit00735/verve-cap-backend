import { Controller, Get, Req, Res } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { Feature } from '../../core/features/feature.decorator';
import { AuthGoogleService } from './auth-google.service';

@Feature('auth-google')
@Controller('auth/google')
export class AuthGoogleController {
  constructor(private readonly googleAuth: AuthGoogleService) {}

  @Get('available')
  available() {
    return this.googleAuth.available();
  }

  @Get()
  async start(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const url = await this.googleAuth.start(
      reply,
      request.ip ?? 'unknown',
    );
    return reply.status(302).redirect(url);
  }

  @Get('callback')
  async callback(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const url = await this.googleAuth.callback(
      request,
      reply,
      request.ip ?? 'unknown',
    );
    return reply.status(302).redirect(url);
  }
}

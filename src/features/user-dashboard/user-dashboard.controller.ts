import { Controller, Get, UseGuards } from '@nestjs/common';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { AppException } from '../../core/errors/app.exception';
import { Feature } from '../../core/features/feature.decorator';
import { UserDashboardService } from './user-dashboard.service';

function requireActor(actor: SessionUser | undefined): SessionUser {
  if (!actor) {
    throw new AppException('unauthorized', 'Sign in required', 401);
  }
  return actor;
}

@Feature('user-dashboard')
@Controller('app')
@UseGuards(AuthGuard, ActiveGuard)
export class UserDashboardController {
  constructor(private readonly dashboard: UserDashboardService) {}

  @Get('workspace')
  workspace(@CurrentUser() actor: SessionUser | undefined) {
    return this.dashboard.workspace(requireActor(actor));
  }

  @Get('dashboard')
  overview(@CurrentUser() actor: SessionUser | undefined) {
    return this.dashboard.overview(requireActor(actor));
  }
}

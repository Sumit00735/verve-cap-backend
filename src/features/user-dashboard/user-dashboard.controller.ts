import { Controller, Get, UseGuards } from '@nestjs/common';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import { Feature } from '../../core/features/feature.decorator';
import { UserDashboardService } from './user-dashboard.service';

@Feature('user-dashboard')
@Controller('app/dashboard')
@UseGuards(AuthGuard, ActiveGuard)
export class UserDashboardController {
  constructor(private readonly dashboard: UserDashboardService) {}

  @Get()
  overview() {
    return this.dashboard.overview();
  }
}
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ActiveGuard } from '../../core/auth/active.guard';
import { AuthGuard } from '../../core/auth/auth.guard';
import type { SessionUser } from '../../core/auth/auth.types';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { AppException } from '../../core/errors/app.exception';
import { Feature } from '../../core/features/feature.decorator';
import { addMatterMemberSchema } from './dto/add-matter-member.dto';
import { updateMatterMemberSchema } from './dto/update-matter-member.dto';
import { MatterMembersService } from './matter-members.service';

@Feature('roles-matter-access')
@Controller('matters/:matterId/members')
@UseGuards(AuthGuard, ActiveGuard)
export class MatterMembersController {
  constructor(private readonly members: MatterMembersService) {}

  @Get()
  async list(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    return this.members.list(actor, matterId);
  }

  @Post()
  async add(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Body() body: unknown,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    const parsed = addMatterMemberSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid member', 400);
    }
    return this.members.add(actor, matterId, parsed.data);
  }

  @Patch(':userId')
  async update(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('userId') userId: string,
    @Body() body: unknown,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    const parsed = updateMatterMemberSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid member', 400);
    }
    return this.members.update(actor, matterId, userId, parsed.data);
  }

  @Delete(':userId')
  async revoke(
    @CurrentUser() actor: SessionUser | undefined,
    @Param('matterId') matterId: string,
    @Param('userId') userId: string,
  ) {
    if (!actor) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }
    return this.members.revoke(actor, matterId, userId);
  }
}
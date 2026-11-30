import { Injectable } from '@nestjs/common';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import type { UpdateProfileInput } from './dto/update-profile.dto';

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
  ) {}

  async getProfile(user: SessionUser) {
    const row = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        email: true,
        name: true,
        company: true,
        contact: true,
        status: true,
        role: true,
        category: true,
        subRole: true,
      },
    });
    if (!row) {
      throw new AppException('not_found', 'Profile not found', 404);
    }
    return { user: row };
  }

  async updateProfile(user: SessionUser, input: UpdateProfileInput) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        name: input.name,
        company: input.company,
        contact: input.contact,
      },
    });

    await this.activity.record({
      actorId: user.id,
      action: 'user.profile_updated',
      targetType: 'user',
      targetId: user.id,
      detail: user.email,
    });

    return this.getProfile(user);
  }
}

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import {
  indianMobilePattern,
  normalizeContact,
} from '../auth-registration/registration-taxonomy';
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
    const contact = normalizeContact(input.contact);
    if (!indianMobilePattern.test(contact)) {
      throw new AppException(
        'bad_request',
        'Enter a 10-digit Indian mobile number',
        400,
      );
    }

    try {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          name: input.name,
          company: input.company,
          contact,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const target = Array.isArray(error.meta?.target)
          ? error.meta.target.join(',')
          : String(error.meta?.target ?? '');
        if (target.includes('contact')) {
          throw new AppException(
            'duplicate_contact',
            'That mobile number is already registered',
            409,
          );
        }
      }
      throw error;
    }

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

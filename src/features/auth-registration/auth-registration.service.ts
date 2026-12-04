import { Inject, Injectable } from '@nestjs/common';
import { Prisma, UserCategory, UserRole } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { PasswordService } from '../../core/auth/password.service';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RedisService } from '../../core/redis/redis.service';
import { SMS_PORT, type SmsPort } from '../../integrations/sms/sms.port';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { EmailOutboxService } from '../notifications/email-outbox.service';
import type { RegisterInput } from './dto/register.dto';
import type { SendVerificationInput } from './dto/send-verification.dto';
import type { VerifyCodeInput } from './dto/verify-code.dto';
import {
  normalizeContact,
  subRoleBelongsToCategory,
} from './registration-taxonomy';

const CODE_TTL_SECONDS = 900;
const codeKey = (contact: string) => `registration:otp:${normalizeContact(contact)}`;

@Injectable()
export class AuthRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly activity: ActivityLogService,
    private readonly mail: EmailOutboxService,
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
    @Inject(SMS_PORT) private readonly sms: SmsPort,
  ) {}

  async sendVerification(input: SendVerificationInput): Promise<{ sent: true }> {
    const contact = normalizeContact(input.contact);
    const taken = await this.prisma.user.findUnique({
      where: { contact },
      select: { id: true },
    });
    if (taken) {
      throw new AppException(
        'duplicate_contact',
        'That mobile number is already registered',
        409,
      );
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.redis.setWithExpiry(codeKey(contact), code, CODE_TTL_SECONDS);
    await this.sms.send({
      to: contact,
      body: `Your DealDesk verification code is ${code}. It expires in 15 minutes.`,
    });
    return { sent: true };
  }

  async verifyCode(input: VerifyCodeInput): Promise<{ verified: true }> {
    const contact = normalizeContact(input.contact);
    await this.assertVerificationCode(contact, input.verificationCode);
    return { verified: true };
  }

  async register(input: RegisterInput): Promise<{ status: 'pending' }> {
    if (!subRoleBelongsToCategory(input.category, input.subRole)) {
      throw new AppException(
        'invalid_role_mapping',
        'Role does not match the selected category',
        400,
      );
    }

    const email = input.email.trim().toLowerCase();
    const contact = normalizeContact(input.contact);
    await this.assertVerificationCode(contact, input.verificationCode);

    let passwordHash: string;
    try {
      passwordHash = await this.passwords.hash(input.password);
    } catch {
      throw new AppException(
        'password_too_short',
        'Use at least 12 characters',
        400,
      );
    }

    const extras = this.toStoredFields(input);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: input.name,
          email,
          contact,
          passwordHash,
          role: UserRole.USER,
          category: input.category,
          subRole: input.subRole,
          ...extras,
        },
      });

      await this.redis.del(codeKey(contact));

      await this.activity.record({
        actorId: user.id,
        action: 'user.registered',
        targetType: 'user',
        targetId: user.id,
        detail: user.email,
      });

      await this.mail.enqueue('registration_received', {
        name: user.name,
        email: user.email,
      });

      return { status: 'pending' };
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
        throw new AppException(
          'duplicate_email',
          'That email is already registered',
          409,
        );
      }
      throw error;
    }
  }

  private toStoredFields(input: RegisterInput) {
    if (input.category === UserCategory.PRACTICING_PROFESSIONAL) {
      return {
        company: input.firmName,
        firmName: input.firmName,
        membershipNo: input.membershipNo,
        entityName: null,
        advisoryFocus: null,
        sebiRegNo: null,
        cinOrLlpin: null,
        designation: null,
      };
    }
    if (input.category === UserCategory.ADVISOR_INTERMEDIARY) {
      return {
        company: input.entityName,
        firmName: null,
        membershipNo: null,
        entityName: input.entityName,
        advisoryFocus: input.advisoryFocus,
        sebiRegNo: input.sebiRegNo?.trim() || null,
        cinOrLlpin: null,
        designation: null,
      };
    }
    if (input.category === UserCategory.CORPORATE_MANAGEMENT) {
      return {
        company: input.companyName,
        firmName: null,
        membershipNo: null,
        entityName: null,
        advisoryFocus: null,
        sebiRegNo: null,
        cinOrLlpin: input.cinOrLlpin,
        designation: input.designation,
      };
    }
    return {
      company: '',
      firmName: null,
      membershipNo: null,
      entityName: null,
      advisoryFocus: null,
      sebiRegNo: null,
      cinOrLlpin: null,
      designation: null,
    };
  }

  private async assertVerificationCode(
    contact: string,
    submitted: string,
  ): Promise<void> {
    const testCode = this.config.env.REGISTRATION_VERIFY_TEST_CODE;
    if (testCode && submitted === testCode) {
      return;
    }

    const stored = await this.redis.get(codeKey(contact));
    if (!stored || stored !== submitted) {
      throw new AppException(
        'invalid_verification_code',
        'Verification code is invalid or expired',
        400,
      );
    }
  }
}

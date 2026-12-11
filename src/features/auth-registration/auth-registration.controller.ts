import { Body, Controller, Post } from '@nestjs/common';
import { Feature } from '../../core/features/feature.decorator';
import { AppException } from '../../core/errors/app.exception';
import { publicZodMessage } from '../../core/errors/public-message';
import { AuthRegistrationService } from './auth-registration.service';
import { registerSchema } from './dto/register.dto';
import { sendVerificationSchema } from './dto/send-verification.dto';
import { verifyCodeSchema } from './dto/verify-code.dto';

@Feature('auth-registration')
@Controller('auth')
export class AuthRegistrationController {
  constructor(private readonly registration: AuthRegistrationService) {}

  @Post('register/verification-code')
  async sendVerificationCode(@Body() body: unknown) {
    const parsed = sendVerificationSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid mobile number', 400);
    }
    return this.registration.sendVerification(parsed.data);
  }

  @Post('register/verify-code')
  async verifyCode(@Body() body: unknown) {
    const parsed = verifyCodeSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppException('bad_request', 'Invalid verification code', 400);
    }
    return this.registration.verifyCode(parsed.data);
  }

  @Post('register')
  async register(@Body() body: unknown) {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      const taxonomyIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === 'subRole' || issue.path[0] === 'category',
      );
      if (taxonomyIssue) {
        throw new AppException(
          'invalid_role_mapping',
          'Role does not match the selected category',
          400,
        );
      }
      throw new AppException(
        'bad_request',
        publicZodMessage(parsed.error.issues),
        400,
      );
    }
    return this.registration.register(parsed.data);
  }
}

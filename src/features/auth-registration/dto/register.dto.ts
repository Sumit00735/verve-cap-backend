import { UserCategory, UserSubRole } from '@prisma/client';
import { z } from 'zod';
import { isStrongPassword } from '../password-policy';
import {
  indianMobileMessage,
  indianMobilePattern,
  normalizeContact,
  sebiRequiredSubRoles,
  subRoleBelongsToCategory,
} from '../registration-taxonomy';

const contactSchema = z
  .string({ error: indianMobileMessage })
  .trim()
  .transform(normalizeContact)
  .refine((value) => indianMobilePattern.test(value), indianMobileMessage);

const passwordSchema = z
  .string({ error: 'Choose a password' })
  .min(12, 'Use at least 12 characters')
  .max(128)
  .refine(
    isStrongPassword,
    'Use upper and lower case letters, a number, and a symbol',
  );

const baseFields = {
  name: z
    .string({ error: 'Enter your name' })
    .trim()
    .min(1, 'Enter your name')
    .max(120),
  email: z
    .string({ error: 'Enter a valid email' })
    .trim()
    .toLowerCase()
    .email('Enter a valid email')
    .max(254),
  contact: contactSchema,
  password: passwordSchema,
  verificationCode: z
    .string({ error: 'Enter the 6-digit code' })
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
  subRole: z.nativeEnum(UserSubRole, { error: 'Select your role' }),
};

export const registerSchema = z
  .discriminatedUnion('category', [
    z
      .object({
        ...baseFields,
        category: z.literal(UserCategory.PRACTICING_PROFESSIONAL),
        firmName: z
          .string({ error: 'Enter your firm name' })
          .trim()
          .min(1, 'Enter your firm name')
          .max(200),
        membershipNo: z
          .string({ error: 'Enter your membership or enrolment number' })
          .trim()
          .min(1, 'Enter your membership or enrolment number')
          .max(80),
      })
      .strict(),
    z
      .object({
        ...baseFields,
        category: z.literal(UserCategory.ADVISOR_INTERMEDIARY),
        entityName: z
          .string({ error: 'Enter your entity or LLP name' })
          .trim()
          .min(1, 'Enter your entity or LLP name')
          .max(200),
        advisoryFocus: z
          .string({ error: 'Enter your advisory focus' })
          .trim()
          .min(1, 'Enter your advisory focus')
          .max(120),
        sebiRegNo: z.string().trim().max(80).optional(),
      })
      .strict(),
    z
      .object({
        ...baseFields,
        category: z.literal(UserCategory.CORPORATE_MANAGEMENT),
        companyName: z
          .string({ error: 'Enter the company name' })
          .trim()
          .min(1, 'Enter the company name')
          .max(200),
        cinOrLlpin: z
          .string({ error: 'Enter the CIN or LLPIN' })
          .trim()
          .min(1, 'Enter the CIN or LLPIN')
          .max(21),
        designation: z
          .string({ error: 'Enter your designation' })
          .trim()
          .min(1, 'Enter your designation')
          .max(120),
      })
      .strict(),
    z
      .object({
        ...baseFields,
        category: z.literal(UserCategory.INVESTOR_MARKET),
      })
      .strict(),
  ])
  .superRefine((value, ctx) => {
    if (!subRoleBelongsToCategory(value.category, value.subRole)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['subRole'],
        message: 'Role does not match the selected category',
      });
    }
    if (
      value.category === UserCategory.ADVISOR_INTERMEDIARY &&
      sebiRequiredSubRoles.has(value.subRole) &&
      !value.sebiRegNo?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sebiRegNo'],
        message: 'SEBI registration number is required for this role',
      });
    }
  });

export type RegisterInput = z.infer<typeof registerSchema>;

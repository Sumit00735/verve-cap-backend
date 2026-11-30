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
  .string()
  .trim()
  .transform(normalizeContact)
  .refine((value) => indianMobilePattern.test(value), indianMobileMessage);

const passwordSchema = z
  .string()
  .min(12)
  .max(128)
  .refine(isStrongPassword, 'Password is too weak');

const baseFields = {
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  contact: contactSchema,
  password: passwordSchema,
  verificationCode: z.string().trim().regex(/^\d{6}$/),
  subRole: z.nativeEnum(UserSubRole),
};

export const registerSchema = z
  .discriminatedUnion('category', [
    z
      .object({
        ...baseFields,
        category: z.literal(UserCategory.PRACTICING_PROFESSIONAL),
        firmName: z.string().trim().min(1).max(200),
        membershipNo: z.string().trim().min(1).max(80),
      })
      .strict(),
    z
      .object({
        ...baseFields,
        category: z.literal(UserCategory.ADVISOR_INTERMEDIARY),
        entityName: z.string().trim().min(1).max(200),
        advisoryFocus: z.string().trim().min(1).max(120),
        sebiRegNo: z.string().trim().max(80).optional(),
      })
      .strict(),
    z
      .object({
        ...baseFields,
        category: z.literal(UserCategory.CORPORATE_MANAGEMENT),
        companyName: z.string().trim().min(1).max(200),
        cinOrLlpin: z.string().trim().min(1).max(21),
        designation: z.string().trim().min(1).max(120),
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

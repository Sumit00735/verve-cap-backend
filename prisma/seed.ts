import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { BRAND_ADMIN_EMAIL, BRAND_NAME } from '../src/core/brand';

const prisma = new PrismaClient();

const SEED_PASSWORD = 'ChangeMe123!Change';

async function ensureUser(input: {
  email: string;
  name: string;
  company: string;
  contact: string;
  role: UserRole;
}): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    process.stdout.write(`Seed: user already exists (${input.email})\n`);
    return;
  }

  const passwordHash = await argon2.hash(SEED_PASSWORD, {
    type: argon2.argon2id,
  });

  await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      company: input.company,
      contact: input.contact,
      passwordHash,
      status: UserStatus.ACTIVE,
      role: input.role,
    },
  });
  process.stdout.write(`Seed: created ${input.role} ${input.email}\n`);
}

async function main(): Promise<void> {
  await ensureUser({
    email: BRAND_ADMIN_EMAIL,
    name: 'Platform Admin',
    company: BRAND_NAME,
    contact: '+91 00000 00000',
    role: UserRole.ADMIN,
  });

  await ensureUser({
    email: 'member@dealdesk.local',
    name: 'Sample Member',
    company: BRAND_NAME,
    contact: '+91 90000 00001',
    role: UserRole.USER,
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    await prisma.$disconnect();
    throw error;
  });
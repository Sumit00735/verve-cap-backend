const technicalNeedles = [
  'expected ',
  'received ',
  'invalid input',
  'invalid_type',
  'undefined',
  'null',
  'zod',
  'prisma',
  'sqlstate',
  'econnrefused',
  'cannot read',
  'internal server',
];

const fieldHints: Record<string, string> = {
  name: 'Enter your name',
  email: 'Enter a valid email',
  contact: 'Enter a 10-digit Indian mobile number',
  password: 'Choose a stronger password of at least 12 characters',
  verificationCode: 'Enter the 6-digit code sent to your mobile',
  subRole: 'Select your role',
  category: 'Select a category',
  firmName: 'Enter your firm name',
  membershipNo: 'Enter your membership or enrolment number',
  entityName: 'Enter your entity or LLP name',
  advisoryFocus: 'Enter your advisory focus',
  sebiRegNo: 'Enter your SEBI registration number',
  companyName: 'Enter the company name',
  cinOrLlpin: 'Enter the CIN or LLPIN',
  designation: 'Enter your designation',
};

export function isTechnicalErrorMessage(text: string): boolean {
  const value = text.trim().toLowerCase();
  if (!value) {
    return true;
  }
  return technicalNeedles.some((needle) => value.includes(needle));
}

export function publicErrorMessage(
  raw: string | undefined | null,
  fallback = 'Please check what you entered and try again.',
): string {
  const text = (raw ?? '').trim();
  if (!text || isTechnicalErrorMessage(text)) {
    return fallback;
  }
  return text;
}

export function publicZodMessage(
  issues: { path: (string | number)[]; message: string }[],
  fallback = 'Please complete all required fields.',
): string {
  const first = issues[0];
  if (!first) {
    return fallback;
  }
  const key = String(first.path[0] ?? '');
  if (isTechnicalErrorMessage(first.message)) {
    return fieldHints[key] ?? fallback;
  }
  return first.message;
}

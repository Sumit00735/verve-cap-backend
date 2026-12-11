import { publicErrorMessage, publicZodMessage } from './public-message';

describe('public error copy', () => {
  it('does not surface Zod type errors', () => {
    expect(
      publicErrorMessage('Invalid input: expected string, received undefined'),
    ).toBe('Please check what you entered and try again.');
  });

  it('maps a missing field path to a plain instruction', () => {
    expect(
      publicZodMessage([
        {
          path: ['membershipNo'],
          message: 'Invalid input: expected string, received undefined',
        },
      ]),
    ).toBe('Enter your membership or enrolment number');
  });
});

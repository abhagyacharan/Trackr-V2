import { describe, expect, it } from 'vitest';
import {
  EMAIL_MESSAGE,
  emailError,
  forgotSchema,
  passwordError,
  passwordGood,
  resetSchema,
  signInSchema,
  signUpSchema,
} from './schemas';

describe('emailError', () => {
  it('accepts a normal address, with spaces around it', () => {
    expect(emailError('sam.lifts@gmail.com')).toBeNull();
    expect(emailError('  sam@example.test ')).toBeNull();
  });
  it.each(['', 'sam.lifts@gmail', 'sam.lifts@', 'no-at-sign', 'a b@c.com'])(
    'rejects %j with the words from the screen',
    (v) => {
      expect(emailError(v)).toBe(EMAIL_MESSAGE);
    },
  );
});

describe('passwordError', () => {
  it('counts what is typed so far', () => {
    expect(passwordError('bench60')).toBe('Use at least 10 characters. 7 so far.');
    expect(passwordError('')).toBe('Use at least 10 characters.');
  });
  it('accepts 10 characters and up to 128', () => {
    expect(passwordError('0123456789')).toBeNull();
    expect(passwordError('x'.repeat(128))).toBeNull();
    expect(passwordError('x'.repeat(129))).toBe('Use at most 128 characters.');
  });
  it('counts characters, not UTF-16 units', () => {
    expect(passwordError('😀'.repeat(9))).not.toBeNull();
    expect(passwordError('😀'.repeat(10))).toBeNull();
  });
});

describe('passwordGood', () => {
  it('says how long once the rule is met', () => {
    expect(passwordGood('squat2pl8sDec')).toBe('13 characters. Good.');
    expect(passwordGood('short')).toBeNull();
  });
});

describe('form schemas', () => {
  it('sign-up needs both a good email and a password of 10', () => {
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: '0123456789' }).success).toBe(true);
    expect(signUpSchema.safeParse({ email: 'a@b', password: '0123456789' }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: '012345678' }).success).toBe(false);
  });
  it('forgot and reset check one field each', () => {
    expect(forgotSchema.safeParse({ email: 'sam.lifts@' }).success).toBe(false);
    expect(resetSchema.safeParse({ password: 'deadlift-dec-26' }).success).toBe(true);
    expect(resetSchema.safeParse({ password: 'qwerty' }).success).toBe(false);
  });
  it('sign-in only needs something in both fields', () => {
    expect(signInSchema.safeParse({ email: 'x', password: 'y' }).success).toBe(true);
    expect(signInSchema.safeParse({ email: '', password: 'y' }).success).toBe(false);
  });
});

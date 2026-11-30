/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { displayName, hashPassword, normalizeUsername, parseId, sessionCookieId, validateSignup, verifyPassword } from './auth';

describe('PBKDF2 password hashing', () => {
  it('round-trips, uses a fresh salt each time, and rejects wrong or tampered hashes', async () => {
    const a = await hashPassword('correct horse');
    const b = await hashPassword('correct horse');
    expect(a).toMatch(/^pbkdf2\$sha256\$100000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword('correct horse', a)).toBe(true);
    expect(await verifyPassword('correct horsf', a)).toBe(false);
    const parts = a.split('$');
    expect(await verifyPassword('correct horse', [...parts.slice(0, 4), b.split('$')[4]].join('$'))).toBe(false);
    expect(await verifyPassword('x', 'PLACEHOLDER_SET_BY_SCRIPT')).toBe(false);
    expect(await verifyPassword('x', 'preview-unusable')).toBe(false);
    expect(await verifyPassword('x', null)).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2$sha256$9999999$AAAA$AAAA')).toBe(false);
  });
});

describe('usernames and sign-up rules', () => {
  it('normalizes and validates', () => {
    expect(normalizeUsername('  MixedCase ')).toBe('mixedcase');
    expect(normalizeUsername('   ')).toBeNull();
    expect(normalizeUsername(5)).toBeNull();
    const prof = { firstName: 'Maya', lastName: 'Lee', email: 'maya@example.com' };
    expect(validateSignup('valid_user', 'longenough', prof)).toBeNull();
    expect(validateSignup('jmandava', 'longenough', prof)).toMatch(/not available/);
    expect(validateSignup('jag', 'longenough', prof)).toMatch(/not available/);
    expect(validateSignup('admin', 'longenough', prof)).toMatch(/not available/);
    expect(validateSignup('okname', 'x'.repeat(201), prof)).toMatch(/at most/);
    expect(validateSignup('okname', 'seven77', prof)).toMatch(/at least 8/);
    expect(validateSignup('.dot', 'longenough', prof)).toMatch(/Username/);
    expect(validateSignup('valid_user', 'longenough', { ...prof, firstName: null })).toMatch(/First name is required/);
    expect(validateSignup('valid_user', 'longenough', { ...prof, email: 'nope' })).toMatch(/valid email/);
  });
  it('display name falls back to the username, and to Jag for the owner', () => {
    expect(displayName({ id: 5, username: 'u', first_name: ' Maya ' })).toBe('Maya');
    expect(displayName({ id: 5, username: 'u', first_name: null })).toBe('u');
    expect(displayName({ id: 1, username: 'jmandava', first_name: null })).toBe('Jag');
  });
});

describe('parseId (the single id parser)', () => {
  it('accepts plain positive decimal ids only', () => {
    expect(parseId('6')).toBe(6);
    expect(parseId('60')).toBe(60);
    expect(parseId('123456789012345')).toBe(123456789012345);
    for (const bad of ['6e1', '0x6', '6.0', '06', '0', '-1', '+6', ' 6', '6 ', '6abc', '', '1e999', '9'.repeat(30), 'NaN', 'Infinity', '٣', undefined, null, 6]) {
      expect(parseId(bad as never), String(bad)).toBeNull();
    }
  });
});

describe('sessionCookieId (anchored)', () => {
  it('matches only a cookie named exactly session', () => {
    expect(sessionCookieId('session=abc-123')).toBe('abc-123');
    expect(sessionCookieId('a=1; session=abc-123; b=2')).toBe('abc-123');
    expect(sessionCookieId('a=1;session=abc')).toBe('abc');
    for (const bad of ['xsession=abc', 'a=session=abc', 'session_id=abc', 'Session=abc', 'session=', 'session=a b', '', null, undefined]) {
      expect(sessionCookieId(bad as never), String(bad)).toBeNull();
    }
  });
});

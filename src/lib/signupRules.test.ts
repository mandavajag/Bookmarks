import { describe, expect, it } from 'vitest';
import { signupProblem } from './signupRules';

describe('signupProblem', () => {
  const ok = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', username: 'adal', password: 'longenough' };
  it('accepts a complete valid form', () => {
    expect(signupProblem(ok)).toBeNull();
  });
  it('requires names, a valid email, a username and an 8+ character password', () => {
    expect(signupProblem({ ...ok, firstName: '' })).toMatch(/First name/);
    expect(signupProblem({ ...ok, email: 'nope' })).toMatch(/valid email/);
    expect(signupProblem({ ...ok, username: 'ab' })).toMatch(/Username/);
    expect(signupProblem({ ...ok, password: 'short' })).toMatch(/at least 8/);
  });
});

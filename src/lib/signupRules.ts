/** Mirrors functions/api/auth.ts so the form can explain problems before posting (the server is the authority). */
export const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,31}$/;
export const SIGNUP_PASSWORD_MIN = 8;
export const NAME_MAX = 50;
export const EMAIL_MAX = 254;
export const EMAIL_LOCAL_MAX = 64;
export const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}' .\u2019-]*$/u;
export const EMAIL_RE = /^[A-Za-z0-9.!#$%&*+\/=?^_`{|}~'-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

export interface SignupFields {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  password: string;
}

export const cleanName = (s: string) => s.trim().replace(/\s+/g, ' ');

function nameProblem(label: string, raw: string): string | null {
  const n = cleanName(raw);
  if (!n) return `${label} is required`;
  if (n.length > NAME_MAX) return `${label} must be at most ${NAME_MAX} characters`;
  if (!NAME_RE.test(n)) return `${label} may only use letters, spaces, apostrophes, dots and hyphens`;
  return null;
}

export function emailProblem(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  if (!e) return 'Email is required';
  if (e.length > EMAIL_MAX || e.indexOf('@') > EMAIL_LOCAL_MAX) return 'That email address is too long';
  if (!EMAIL_RE.test(e) || e.includes('..')) return 'Enter a valid email address';
  return null;
}

export function signupProblem(f: SignupFields): string | null {
  const p = nameProblem('First name', f.firstName) ?? nameProblem('Last name', f.lastName) ?? emailProblem(f.email);
  if (p) return p;
  const u = f.username.trim().toLowerCase();
  if (!USERNAME_RE.test(u)) {
    return 'Username must be 3–32 characters: letters, numbers, dot, dash or underscore, starting with a letter or number';
  }
  if (f.password.length < SIGNUP_PASSWORD_MIN) return `Password must be at least ${SIGNUP_PASSWORD_MIN} characters`;
  return null;
}

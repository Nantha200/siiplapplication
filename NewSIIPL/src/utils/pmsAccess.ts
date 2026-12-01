import type { UserRole } from '../types/auth';

export function hasPmsRole(actual: UserRole | null | undefined, expected: 'ADMIN' | 'STAFF'): boolean {
  if (actual === 'ADMIN') return true;
  return actual === expected;
}

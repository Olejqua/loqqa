import { describe, expect, it } from 'vitest';

import { mapClerkRoleToProjectRole } from '../../../src/lib/auth/auth-adapter.mjs';

describe('auth adapter role mapping', () => {
  it('maps org:admin to owner', () => {
    expect(mapClerkRoleToProjectRole('org:admin')).toBe('owner');
  });

  it('throws for unknown role', () => {
    expect(() => mapClerkRoleToProjectRole('org:guest')).toThrow(
      'Unsupported Clerk organization role: org:guest'
    );
  });
});

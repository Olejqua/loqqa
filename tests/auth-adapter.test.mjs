import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mapClerkRoleToProjectRole,
  assertSupportedClerkRole
} from '../src/lib/auth/auth-adapter.mjs';

test('maps supported clerk roles to project roles', () => {
  assert.equal(mapClerkRoleToProjectRole('org:admin'), 'owner');
  assert.equal(mapClerkRoleToProjectRole('org:translator'), 'translator');
  assert.equal(mapClerkRoleToProjectRole('org:reviewer'), 'reviewer');
  assert.equal(mapClerkRoleToProjectRole('org:member'), 'translator');
});

test('throws for unsupported clerk role', () => {
  assert.throws(
    () => mapClerkRoleToProjectRole('org:guest'),
    /Unsupported Clerk organization role: org:guest/
  );
});

test('assertSupportedClerkRole returns role for valid values', () => {
  assert.equal(assertSupportedClerkRole('org:admin'), 'org:admin');
});

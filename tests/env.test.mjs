import test from 'node:test';
import assert from 'node:assert/strict';

import { getEnv, getRequiredEnv } from '../src/lib/env.mjs';

test('returns env value when key exists', () => {
  process.env.APP_TEST_EXISTS = 'present';
  assert.equal(getEnv('APP_TEST_EXISTS'), 'present');
  delete process.env.APP_TEST_EXISTS;
});

test('returns fallback when env key does not exist', () => {
  assert.equal(getEnv('APP_TEST_MISSING', 'fallback'), 'fallback');
});

test('throws clear error for missing required env', () => {
  delete process.env.APP_TEST_REQUIRED;

  assert.throws(
    () => getRequiredEnv('APP_TEST_REQUIRED'),
    /Missing required environment variable: APP_TEST_REQUIRED/
  );
});

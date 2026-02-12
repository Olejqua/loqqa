import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateAutomationRule,
  normalizeBranchPattern
} from '../src/lib/domain/automation-rules.mjs';

test('accepts branch_push rule with glob-like pattern', () => {
  const rule = validateAutomationRule({
    triggerType: 'branch_push',
    branchPattern: 'feature/*',
    autoApprove: false
  });

  assert.equal(rule.triggerType, 'branch_push');
  assert.equal(rule.branchPattern, 'feature/*');
  assert.equal(rule.autoApprove, false);
});

test('accepts ci_call rule without branch pattern', () => {
  const rule = validateAutomationRule({
    triggerType: 'ci_call',
    autoApprove: true
  });

  assert.equal(rule.triggerType, 'ci_call');
  assert.equal(rule.autoApprove, true);
});

test('rejects branch_push rule without branch pattern', () => {
  assert.throws(
    () =>
      validateAutomationRule({
        triggerType: 'branch_push',
        autoApprove: false
      }),
    /branchPattern is required/
  );
});

test('rejects unsupported trigger type', () => {
  assert.throws(
    () =>
      validateAutomationRule({
        triggerType: 'manual',
        autoApprove: false
      }),
    /Unsupported triggerType/
  );
});

test('normalizes branch pattern by trimming whitespace', () => {
  assert.equal(normalizeBranchPattern('  release/*  '), 'release/*');
});

test('normalizes empty branch pattern to null', () => {
  assert.equal(normalizeBranchPattern('   '), null);
});

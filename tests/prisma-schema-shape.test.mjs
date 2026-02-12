import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const schemaPath = new URL('../prisma/schema.prisma', import.meta.url);

function readSchema() {
  return readFileSync(schemaPath, 'utf8');
}

test('defines required enums for v1 workflows', () => {
  const schema = readSchema();

  for (const enumName of [
    'ProjectRole',
    'TranslationStatus',
    'AiJobStatus',
    'BillingMode',
    'AutomationTriggerType'
  ]) {
    assert.match(schema, new RegExp(`enum\\s+${enumName}\\s+{`));
  }
});

test('defines required models for v1 core', () => {
  const schema = readSchema();

  for (const modelName of [
    'Organization',
    'User',
    'Membership',
    'Project',
    'TranslationKey',
    'Translation',
    'AiJob',
    'BillingLedger',
    'AutomationRule'
  ]) {
    assert.match(schema, new RegExp(`model\\s+${modelName}\\s+{`));
  }
});

test('uses snake_case db mappings and relation indexes', () => {
  const schema = readSchema();

  assert.match(schema, /@@map\("organizations"\)/);
  assert.match(schema, /@@map\("translation_keys"\)/);
  assert.match(schema, /@@index\(\[projectId, status\]\)/);
  assert.match(schema, /@@index\(\[organizationId, createdAt\]\)/);
});

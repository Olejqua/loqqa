import { createHash } from 'node:crypto';

export type FlattenedLocaleRow = {
  namespace: string;
  key: string;
  sourceText: string;
  checksum: string;
};

function createChecksum(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function flattenObject(input: unknown, parentKey: string, result: Array<{ key: string; sourceText: string }>) {
  if (typeof input === 'string') {
    result.push({ key: parentKey, sourceText: input });
    return;
  }

  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const entries = Object.entries(input as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    for (const [childKey, childValue] of entries) {
      const nextKey = parentKey ? `${parentKey}.${childKey}` : childKey;
      flattenObject(childValue, nextKey, result);
    }
  }
}

export function flattenLocaleJson(content: string, namespace: string): FlattenedLocaleRow[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Invalid locale JSON content');
  }

  const flattened: Array<{ key: string; sourceText: string }> = [];
  flattenObject(parsed, '', flattened);

  return flattened
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((row) => ({
      namespace,
      key: row.key,
      sourceText: row.sourceText,
      checksum: createChecksum(row.sourceText)
    }));
}

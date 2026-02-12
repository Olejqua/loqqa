import { describe, expect, it } from 'vitest';

import { flattenLocaleJson } from '../../../../src/lib/localization/json-flatten';

describe('flattenLocaleJson', () => {
  it('flattens nested json keys into dot notation with namespace', () => {
    const input = JSON.stringify({
      common: {
        title: 'Hello',
        subtitle: 'World'
      },
      button: {
        save: 'Save'
      }
    });

    const rows = flattenLocaleJson(input, 'messages');

    expect(rows).toEqual([
      expect.objectContaining({ namespace: 'messages', key: 'button.save', sourceText: 'Save' }),
      expect.objectContaining({ namespace: 'messages', key: 'common.subtitle', sourceText: 'World' }),
      expect.objectContaining({ namespace: 'messages', key: 'common.title', sourceText: 'Hello' })
    ]);
  });

  it('returns deterministic sorted order regardless of input key order', () => {
    const inputA = JSON.stringify({ b: 'B', a: 'A' });
    const inputB = JSON.stringify({ a: 'A', b: 'B' });

    const keysA = flattenLocaleJson(inputA, 'messages').map((row) => row.key);
    const keysB = flattenLocaleJson(inputB, 'messages').map((row) => row.key);

    expect(keysA).toEqual(['a', 'b']);
    expect(keysB).toEqual(['a', 'b']);
  });

  it('throws clear error for invalid json', () => {
    expect(() => flattenLocaleJson('{invalid', 'messages')).toThrow('Invalid locale JSON content');
  });
});

import { describe, expect, it, vi } from 'vitest';

import { createVercelAiProviderAdapter } from '../../../../src/lib/ai/providers/vercel-ai-provider';

describe('createVercelAiProviderAdapter', () => {
  it('uses managed api key from env resolver', async () => {
    const generateTextFn = vi.fn(async () => ({
      text: '{"fr":"Bonjour"}',
      usage: { inputTokens: 12, outputTokens: 6 }
    }));
    const getManagedApiKey = vi.fn(() => 'managed-key');
    const openaiModelFactory = vi.fn((model: string) => ({ provider: 'openai', model }));

    const adapter = createVercelAiProviderAdapter({
      generateTextFn,
      getManagedApiKey,
      openaiModelFactory
    });

    const result = await adapter.translateBatch({
      provider: 'openai',
      model: 'gpt-4.1-mini',
      sourceLocale: 'en',
      targetLocale: 'fr',
      input: [{ key: 'welcome', sourceText: 'Hello' }],
      mode: 'managed'
    });

    expect(result).toEqual({
      rawText: '{"fr":"Bonjour"}',
      inputTokens: 12,
      outputTokens: 6
    });
    expect(getManagedApiKey).toHaveBeenCalledWith('openai');
    expect(openaiModelFactory).toHaveBeenCalledWith('gpt-4.1-mini', 'managed-key');
    expect(generateTextFn).toHaveBeenCalledTimes(1);
  });

  it('requires byok key in byok mode', async () => {
    const adapter = createVercelAiProviderAdapter({
      generateTextFn: vi.fn(),
      getManagedApiKey: vi.fn(),
      openaiModelFactory: vi.fn()
    });

    await expect(
      adapter.translateBatch({
        provider: 'openai',
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocale: 'fr',
        input: [{ key: 'welcome', sourceText: 'Hello' }],
        mode: 'byok'
      })
    ).rejects.toThrow('byok_api_key_missing');
  });
});

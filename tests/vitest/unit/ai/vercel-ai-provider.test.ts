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

  it('uses explicit managed api key override when provided by caller', async () => {
    const generateTextFn = vi.fn(async () => ({
      text: '{"fr":"Bonjour"}',
      usage: { inputTokens: 1, outputTokens: 1 }
    }));
    const getManagedApiKey = vi.fn(() => 'managed-key-from-env');
    const openaiModelFactory = vi.fn((model: string, apiKey: string) => ({ provider: 'openai', model, apiKey }));

    const adapter = createVercelAiProviderAdapter({
      generateTextFn,
      getManagedApiKey,
      openaiModelFactory
    });

    await adapter.translateBatch({
      provider: 'openai',
      model: 'gpt-4.1-mini',
      sourceLocale: 'en',
      targetLocale: 'fr',
      input: [{ key: 'welcome', sourceText: 'Hello' }],
      mode: 'managed',
      apiKey: 'managed-key-from-resolver'
    });

    expect(openaiModelFactory).toHaveBeenCalledWith('gpt-4.1-mini', 'managed-key-from-resolver');
    expect(getManagedApiKey).not.toHaveBeenCalled();
  });

  it('normalizes fenced json output to plain json payload', async () => {
    const generateTextFn = vi.fn(async () => ({
      text: '```json\n{"common.welcome":"Bonjour"}\n```',
      usage: { inputTokens: 3, outputTokens: 2 }
    }));
    const adapter = createVercelAiProviderAdapter({
      generateTextFn,
      getManagedApiKey: vi.fn(() => 'managed-key'),
      openaiModelFactory: vi.fn(() => ({ provider: 'openai' }))
    });

    const result = await adapter.translateBatch({
      provider: 'openai',
      model: 'gpt-4.1-mini',
      sourceLocale: 'en',
      targetLocale: 'fr',
      input: [{ key: 'common.welcome', sourceText: 'Hello' }],
      mode: 'managed'
    });

    expect(result.rawText).toBe('{"common.welcome":"Bonjour"}');
  });

  it('maps provider rate limit errors to unified taxonomy', async () => {
    const adapter = createVercelAiProviderAdapter({
      generateTextFn: vi.fn(async () => {
        throw new Error('429 rate limit exceeded');
      }),
      getManagedApiKey: vi.fn(() => 'managed-key'),
      openaiModelFactory: vi.fn(() => ({ provider: 'openai' }))
    });

    await expect(
      adapter.translateBatch({
        provider: 'openai',
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocale: 'fr',
        input: [{ key: 'common.welcome', sourceText: 'Hello' }],
        mode: 'managed'
      })
    ).rejects.toThrow('ai_provider_rate_limited');
  });

  it('maps provider timeout errors to unified taxonomy', async () => {
    const adapter = createVercelAiProviderAdapter({
      generateTextFn: vi.fn(async () => {
        throw new Error('request timeout');
      }),
      getManagedApiKey: vi.fn(() => 'managed-key'),
      openaiModelFactory: vi.fn(() => ({ provider: 'openai' }))
    });

    await expect(
      adapter.translateBatch({
        provider: 'openai',
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocale: 'fr',
        input: [{ key: 'common.welcome', sourceText: 'Hello' }],
        mode: 'managed'
      })
    ).rejects.toThrow('ai_provider_timeout');
  });
});

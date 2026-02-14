import { describe, expect, it, vi } from 'vitest';

import { createApiKeyResolver } from '../../../../src/lib/ai/providers/api-key-resolver';

describe('createApiKeyResolver', () => {
  it('returns managed key from environment map', async () => {
    const resolver = createApiKeyResolver({
      getEnv: (key) => (key === 'GOOGLE_GENERATIVE_AI_API_KEY' ? 'google-managed-key' : undefined),
      getByokSecret: vi.fn()
    });

    await expect(
      resolver.resolve({
        mode: 'managed',
        provider: 'google',
        organizationId: 'org-1'
      })
    ).resolves.toBe('google-managed-key');
  });

  it('throws when managed key is missing', async () => {
    const resolver = createApiKeyResolver({
      getEnv: () => undefined,
      getByokSecret: vi.fn()
    });

    await expect(
      resolver.resolve({
        mode: 'managed',
        provider: 'openai',
        organizationId: 'org-1'
      })
    ).rejects.toThrow('managed_api_key_missing:openai');
  });

  it('returns byok secret from storage', async () => {
    const resolver = createApiKeyResolver({
      getEnv: (key) => (key === 'BYOK_ENCRYPTION_KEY' ? 'A'.repeat(32) : undefined),
      getByokSecret: vi.fn(async () => 'enc:v1:encrypted-secret-value'),
      decryptSecret: vi.fn(() => 'decrypted-byok-key')
    });

    await expect(
      resolver.resolve({
        mode: 'byok',
        provider: 'anthropic',
        organizationId: 'org-1'
      })
    ).resolves.toBe('decrypted-byok-key');
  });

  it('returns plaintext byok secret for legacy non-encrypted records', async () => {
    const resolver = createApiKeyResolver({
      getEnv: () => undefined,
      getByokSecret: vi.fn(async () => 'legacy-plaintext-key'),
      decryptSecret: vi.fn()
    });

    await expect(
      resolver.resolve({
        mode: 'byok',
        provider: 'anthropic',
        organizationId: 'org-1'
      })
    ).resolves.toBe('legacy-plaintext-key');
  });

  it('throws explicit error when encrypted byok secret cannot be decrypted', async () => {
    const resolver = createApiKeyResolver({
      getEnv: () => undefined,
      getByokSecret: vi.fn(async () => 'enc:v1:broken-value'),
      decryptSecret: vi.fn(() => {
        throw new Error('decrypt_failed');
      })
    });

    await expect(
      resolver.resolve({
        mode: 'byok',
        provider: 'anthropic',
        organizationId: 'org-1'
      })
    ).rejects.toThrow('byok_api_key_invalid:anthropic');
  });

  it('throws when byok secret is missing', async () => {
    const resolver = createApiKeyResolver({
      getEnv: () => undefined,
      getByokSecret: vi.fn(async () => null)
    });

    await expect(
      resolver.resolve({
        mode: 'byok',
        provider: 'anthropic',
        organizationId: 'org-1'
      })
    ).rejects.toThrow('byok_api_key_missing:anthropic');
  });
});

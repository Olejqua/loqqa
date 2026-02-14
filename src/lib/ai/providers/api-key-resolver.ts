import { prisma } from '@/lib/db/prisma-client';
import { decryptSecret, isEncryptedSecret } from '@/lib/security/encryption';

import type { AiProviderName, AiTranslationMode } from './types';

type ResolveApiKeyInput = {
  mode: AiTranslationMode;
  provider: AiProviderName;
  organizationId: string;
};

type ApiKeyResolverDeps = {
  getEnv: (key: string) => string | undefined;
  getByokSecret: (input: { organizationId: string; provider: AiProviderName }) => Promise<string | null>;
  decryptSecret: (ciphertext: string, encryptionKey: string) => string;
};

const managedEnvByProvider: Record<AiProviderName, string> = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY'
};

async function defaultGetByokSecret(input: {
  organizationId: string;
  provider: AiProviderName;
}): Promise<string | null> {
  const row = await prisma.byokSecret.findUnique({
    where: {
      organizationId_provider: {
        organizationId: input.organizationId,
        provider: input.provider
      }
    },
    select: {
      encryptedKey: true
    }
  });

  return row?.encryptedKey ?? null;
}

export function createApiKeyResolver(overrides: Partial<ApiKeyResolverDeps> = {}) {
  const deps: ApiKeyResolverDeps = {
    getEnv: (key) => process.env[key],
    getByokSecret: defaultGetByokSecret,
    decryptSecret,
    ...overrides
  };

  return {
    async resolve(input: ResolveApiKeyInput): Promise<string> {
      if (input.mode === 'managed') {
        const envKey = managedEnvByProvider[input.provider];
        const value = deps.getEnv(envKey);
        if (!value || value.trim().length === 0) {
          throw new Error(`managed_api_key_missing:${input.provider}`);
        }
        return value;
      }

      const value = await deps.getByokSecret({
        organizationId: input.organizationId,
        provider: input.provider
      });

      if (!value || value.trim().length === 0) {
        throw new Error(`byok_api_key_missing:${input.provider}`);
      }

      if (isEncryptedSecret(value)) {
        const encryptionKey = deps.getEnv('BYOK_ENCRYPTION_KEY');
        if (!encryptionKey || encryptionKey.trim().length === 0) {
          throw new Error(`byok_api_key_invalid:${input.provider}`);
        }

        try {
          return deps.decryptSecret(value, encryptionKey);
        } catch {
          throw new Error(`byok_api_key_invalid:${input.provider}`);
        }
      }

      return value;
    }
  };
}

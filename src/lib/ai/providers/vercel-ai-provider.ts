import type {
  AiProviderAdapter,
  AiProviderName,
  AiTranslateBatchInput,
  AiTranslateBatchResult
} from './types';

type GenerateTextResult = {
  text?: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
};

type CreateVercelAiProviderAdapterDeps = {
  generateTextFn: (args: { model: unknown; prompt: string }) => Promise<GenerateTextResult>;
  getManagedApiKey: (provider: AiProviderName) => string;
  openaiModelFactory: (model: string, apiKey: string) => Promise<unknown> | unknown;
  anthropicModelFactory: (model: string, apiKey: string) => Promise<unknown> | unknown;
  googleModelFactory: (model: string, apiKey: string) => Promise<unknown> | unknown;
};

function sanitizeRawText(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && typeof fenceMatch[1] === 'string') {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

function toProviderError(error: unknown): Error {
  const message = error instanceof Error ? error.message : 'ai_provider_request_failed';

  if (
    message === 'managed_api_key_missing' ||
    message.startsWith('managed_api_key_missing:') ||
    message === 'byok_api_key_missing' ||
    message.startsWith('byok_api_key_missing:') ||
    message.startsWith('ai_provider_')
  ) {
    return new Error(message);
  }

  const normalized = message.toLowerCase();

  if (normalized.includes('rate limit') || normalized.includes('429')) {
    return new Error('ai_provider_rate_limited');
  }

  if (normalized.includes('timeout') || normalized.includes('timed out') || normalized.includes('etimedout')) {
    return new Error('ai_provider_timeout');
  }

  if (
    normalized.includes('unauthorized') ||
    normalized.includes('invalid api key') ||
    normalized.includes('authentication') ||
    normalized.includes('forbidden') ||
    normalized.includes('401') ||
    normalized.includes('403')
  ) {
    return new Error('ai_provider_auth_failed');
  }

  return new Error('ai_provider_request_failed');
}

function defaultGetManagedApiKey(provider: AiProviderName): string {
  const envKeyByProvider: Record<AiProviderName, string> = {
    openai: 'OPENAI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
    google: 'GOOGLE_GENERATIVE_AI_API_KEY'
  };

  const value = process.env[envKeyByProvider[provider]];
  if (!value || value.length === 0) {
    throw new Error(`managed_api_key_missing:${provider}`);
  }

  return value;
}

async function defaultOpenaiModelFactory(model: string, apiKey: string) {
  const { createOpenAI } = await import('@ai-sdk/openai');
  const openai = createOpenAI({ apiKey });
  return openai(model);
}

async function defaultAnthropicModelFactory(model: string, apiKey: string) {
  const { createAnthropic } = await import('@ai-sdk/anthropic');
  const anthropic = createAnthropic({ apiKey });
  return anthropic(model);
}

async function defaultGoogleModelFactory(model: string, apiKey: string) {
  const { createGoogleGenerativeAI } = await import('@ai-sdk/google');
  const google = createGoogleGenerativeAI({ apiKey });
  return google(model);
}

function buildTranslationPrompt(input: AiTranslateBatchInput): string {
  const lines = input.input.map((entry) => `${entry.key}=${entry.sourceText}`).join('\n');

  return [
    `Translate from ${input.sourceLocale} to ${input.targetLocale}.`,
    'Return strict JSON map where key is translation key and value is translated text.',
    'Do not include markdown fences.',
    lines
  ].join('\n\n');
}

export function createVercelAiProviderAdapter(
  overrides: Partial<CreateVercelAiProviderAdapterDeps> = {}
): AiProviderAdapter {
  const deps: CreateVercelAiProviderAdapterDeps = {
    generateTextFn: async () => {
      throw new Error('generate_text_not_configured');
    },
    getManagedApiKey: defaultGetManagedApiKey,
    openaiModelFactory: defaultOpenaiModelFactory,
    anthropicModelFactory: defaultAnthropicModelFactory,
    googleModelFactory: defaultGoogleModelFactory,
    ...overrides
  };

  function resolveApiKey(input: AiTranslateBatchInput): string {
    if (input.mode === 'byok') {
      if (!input.apiKey || input.apiKey.length === 0) {
        throw new Error('byok_api_key_missing');
      }
      return input.apiKey;
    }

    if (input.apiKey && input.apiKey.length > 0) {
      return input.apiKey;
    }

    return deps.getManagedApiKey(input.provider);
  }

  async function resolveModel(provider: AiProviderName, model: string, apiKey: string): Promise<unknown> {
    if (provider === 'openai') {
      return await deps.openaiModelFactory(model, apiKey);
    }

    if (provider === 'anthropic') {
      return await deps.anthropicModelFactory(model, apiKey);
    }

    return await deps.googleModelFactory(model, apiKey);
  }

  return {
    async translateBatch(input: AiTranslateBatchInput): Promise<AiTranslateBatchResult> {
      try {
        const apiKey = resolveApiKey(input);
        const model = await resolveModel(input.provider, input.model, apiKey);
        const prompt = buildTranslationPrompt(input);

        const result = await deps.generateTextFn({
          model,
          prompt
        });

        return {
          rawText: sanitizeRawText(result.text ?? ''),
          inputTokens: result.usage?.inputTokens ?? 0,
          outputTokens: result.usage?.outputTokens ?? 0
        };
      } catch (error) {
        throw toProviderError(error);
      }
    }
  };
}

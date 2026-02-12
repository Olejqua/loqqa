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
      const apiKey = resolveApiKey(input);
      const model = await resolveModel(input.provider, input.model, apiKey);
      const prompt = buildTranslationPrompt(input);

      const result = await deps.generateTextFn({
        model,
        prompt
      });

      return {
        rawText: result.text ?? '',
        inputTokens: result.usage?.inputTokens ?? 0,
        outputTokens: result.usage?.outputTokens ?? 0
      };
    }
  };
}

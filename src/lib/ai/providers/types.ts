export type AiProviderName = 'openai' | 'anthropic' | 'google';

export type AiTranslationMode = 'managed' | 'byok';

export type AiTranslationInputItem = {
  key: string;
  sourceText: string;
};

export type AiTranslateBatchInput = {
  provider: AiProviderName;
  model: string;
  sourceLocale: string;
  targetLocale: string;
  input: AiTranslationInputItem[];
  mode: AiTranslationMode;
  apiKey?: string;
};

export type AiTranslateBatchResult = {
  rawText: string;
  inputTokens: number;
  outputTokens: number;
};

export type AiProviderAdapter = {
  translateBatch: (input: AiTranslateBatchInput) => Promise<AiTranslateBatchResult>;
};

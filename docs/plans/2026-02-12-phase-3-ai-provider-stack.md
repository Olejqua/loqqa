# Phase 3: AI Provider Stack Decision (MVP v1)

Date: 2026-02-12
Status: Proposed and ready for implementation

## Context

Current project baseline:
- Next.js 16 + TypeScript + Prisma + Clerk
- GitHub import/export vertical slice already implemented
- Need to start Phase 3: AI translation jobs + provider abstraction + queue processing

MVP requirements from product plan:
- Multiple AI providers
- Managed billing mode + BYOK mode
- Human review workflow downstream
- Fast implementation with low architectural risk

## Candidate Libraries (current ecosystem)

### 1) Vercel AI SDK (`ai` + provider packages)

Why it is relevant:
- TypeScript-first provider-agnostic API.
- Native fit for Next.js server routes/actions.
- Unified interfaces for text generation/streaming/tool usage.

Provider packages we can use immediately:
- `@ai-sdk/openai`
- `@ai-sdk/anthropic`
- `@ai-sdk/google`

Pros:
- Fastest path to multi-provider support in one code path.
- Lowest integration overhead for our stack.
- Clean abstraction boundary for BYOK and managed modes.

Cons:
- Adds one abstraction layer; still need provider-specific tuning for quality/cost.

### 2) Official provider SDKs (direct)

Primary options:
- `openai` (OpenAI official TS SDK)
- `@anthropic-ai/sdk` (Anthropic official TS SDK)
- `@google/genai` (Gemini/Vertex official TS SDK)

Pros:
- Full access to each provider's latest features immediately.
- Less abstraction leakage for provider-specific controls.

Cons:
- More duplicated code across providers.
- Slower to build and maintain a normalized interface.

### 3) LangChain.js (`langchain`)

Pros:
- Strong orchestration, tools, retrieval, agent workflows.

Cons for our current phase:
- Overkill for translation batch pipeline MVP.
- Increases complexity before core translation flow is stable.

Decision:
- Defer LangChain for MVP v1 translation pipeline.
- Revisit for advanced agentic workflows (MVP+).

### 4) Gateway options (optional)

- LiteLLM Proxy: strong central routing/budget/fallback capabilities, but introduces new infra service.
- OpenRouter: easy model aggregation via OpenAI-compatible API, useful as additional provider source.

Decision:
- Keep as optional adapters for later iteration.
- Do not make gateway a blocker for Phase 3 start.

## Recommended Stack for Phase 3 (MVP)

### Core decision

Use **Vercel AI SDK as the default provider abstraction**, with provider packages:
- `ai`
- `@ai-sdk/openai`
- `@ai-sdk/anthropic`
- `@ai-sdk/google`

Keep an internal adapter boundary:
- `src/lib/ai/providers/types.ts`
- `src/lib/ai/providers/vercel-ai-provider.ts`
- `src/lib/ai/providers/index.ts`

This keeps us provider-agnostic while preserving ability to add direct SDK drivers later.

### Why this is best now

- Minimizes time-to-first-working Phase 3 pipeline.
- Aligns with our existing Next.js TypeScript architecture.
- Keeps future flexibility for direct SDK and gateway integrations.

## Proposed Provider Abstraction (MVP shape)

`translateBatch(input)` should normalize:
- `provider` (`openai | anthropic | google`)
- `model`
- `sourceLocale`
- `targetLocale`
- array of keys/text
- runtime mode (`managed | byok`)

Returns normalized output:
- translated strings
- per-item status/error
- token usage + estimated cost metadata
- raw provider response id for auditability

## Implementation Order (next execution)

1. Add AI provider packages and env contract.
2. Build provider interface + Vercel AI SDK implementation.
3. Add `POST /api/internal/ai/jobs` (create queued job).
4. Add worker skeleton for translation batch execution.
5. Persist job status + token/cost fields into existing `ai_jobs` / ledger tables.
6. Add unit tests for provider adapter and job lifecycle.

## Notes

- Managed vs BYOK should be resolved server-side per project billing mode.
- No provider keys in client code.
- Add strict audit event on each AI job execution and provider call envelope.

## Sources

- Vercel AI SDK repository and docs: https://github.com/vercel/ai
- AI SDK providers docs: https://ai-sdk.dev/providers/ai-sdk-providers/anthropic
- OpenAI official JS SDK: https://github.com/openai/openai-node
- Anthropic official TypeScript SDK: https://github.com/anthropics/anthropic-sdk-typescript
- Google Gen AI JS SDK: https://github.com/googleapis/js-genai
- LangChain.js repository: https://github.com/langchain-ai/langchainjs
- LiteLLM docs: https://docs.litellm.ai/
- OpenRouter API auth/docs: https://openrouter.ai/docs/api/reference/authentication

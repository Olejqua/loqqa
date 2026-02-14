import { describe, expect, it, vi } from 'vitest';

import { handleAiJobRun } from '../../../../src/app/api/internal/ai/jobs/run/route';

describe('handleAiJobRun', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: '' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('returns 200 with execution summary on success', async () => {
    const executeAiJob = vi.fn(async () => ({
      jobId: 'job-1',
      status: 'completed' as const,
      totalInputTokens: 30,
      totalOutputTokens: 15
    }));

    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'job-1' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      jobId: 'job-1',
      status: 'completed',
      totalInputTokens: 30,
      totalOutputTokens: 15
    });
    expect(executeAiJob).toHaveBeenCalledWith('job-1');
  });

  it('returns 404 for unknown job id', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'missing-job' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn(async () => {
        throw new Error('ai_job_not_found');
      })
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'ai_job_not_found' });
  });

  it('returns 409 when job is not queued', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'job-1' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn(async () => {
        throw new Error('ai_job_not_queued');
      })
    });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'ai_job_not_queued' });
  });

  it('returns explicit missing key error when provider credentials are not configured', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'job-1' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn(async () => {
        throw new Error('managed_api_key_missing:google');
      })
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'managed_api_key_missing:google'
    });
  });

  it('returns explicit invalid byok key error when decryption fails', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'job-1' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn(async () => {
        throw new Error('byok_api_key_invalid:anthropic');
      })
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'byok_api_key_invalid:anthropic'
    });
  });

  it('returns 429 when provider is rate limited', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'job-1' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn(async () => {
        throw new Error('ai_provider_rate_limited');
      })
    });

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'ai_provider_rate_limited'
    });
  });

  it('returns 504 when provider times out', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'job-1' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn(async () => {
        throw new Error('ai_provider_timeout');
      })
    });

    expect(response.status).toBe(504);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'ai_provider_timeout'
    });
  });

  it('returns 502 when provider request fails', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ jobId: 'job-1' })
    });

    const response = await handleAiJobRun(request, {
      executeAiJob: vi.fn(async () => {
        throw new Error('ai_provider_request_failed');
      })
    });

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: 'ai_provider_request_failed'
    });
  });
});

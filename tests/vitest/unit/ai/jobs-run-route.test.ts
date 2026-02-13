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
});

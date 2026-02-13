import { describe, expect, it, vi } from 'vitest';

import { handleAiJobCreate } from '../../../../src/app/api/internal/ai/jobs/route';

describe('handleAiJobCreate', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs', {
      method: 'POST',
      body: JSON.stringify({ projectId: '' })
    });

    const response = await handleAiJobCreate(request, {
      getProjectForJob: vi.fn(),
      createAiJob: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('returns 404 when project is missing', async () => {
    const request = new Request('http://localhost/api/internal/ai/jobs', {
      method: 'POST',
      body: JSON.stringify({
        projectId: 'project-1',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocales: ['fr']
      })
    });

    const response = await handleAiJobCreate(request, {
      getProjectForJob: vi.fn(async () => null),
      createAiJob: vi.fn()
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'project_not_found' });
  });

  it('creates queued ai job for existing project', async () => {
    const getProjectForJob = vi.fn(async () => ({
      id: 'project-1',
      billingMode: 'managed' as const,
      organizationId: 'org-1'
    }));
    const createAiJob = vi.fn(async () => ({
      id: 'job-1',
      projectId: 'project-1',
      status: 'queued'
    }));

    const request = new Request('http://localhost/api/internal/ai/jobs', {
      method: 'POST',
      body: JSON.stringify({
        projectId: 'project-1',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocales: ['fr', 'de'],
        initiatedByUserId: 'user-1'
      })
    });

    const response = await handleAiJobCreate(request, {
      getProjectForJob,
      createAiJob
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      jobId: 'job-1',
      status: 'queued'
    });
    expect(getProjectForJob).toHaveBeenCalledWith('project-1');
    expect(createAiJob).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocales: ['fr', 'de'],
        initiatedByUserId: 'user-1'
      })
    );
  });
});

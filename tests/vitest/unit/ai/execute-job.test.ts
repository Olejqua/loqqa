import { describe, expect, it, vi } from 'vitest';

import { executeAiJob } from '../../../../src/lib/ai/jobs/execute-job';

describe('executeAiJob', () => {
  it('executes queued job and marks it completed with usage totals', async () => {
    const deps = {
      getQueuedJob: vi.fn(async () => ({
        id: 'job-1',
        projectId: 'project-1',
        organizationId: 'org-1',
        initiatedByUserId: 'user-1',
        billingMode: 'managed' as const,
        status: 'queued' as const,
        provider: 'openai' as const,
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocales: ['fr', 'de']
      })),
      markRunning: vi.fn(async () => {}),
      getSourceKeys: vi.fn(async () => [
        { id: 'tk-1', namespace: 'common', key: 'welcome', sourceText: 'Hello' },
        { id: 'tk-2', namespace: 'common', key: 'bye', sourceText: 'Bye' }
      ]),
      resolveApiKey: vi.fn(async () => 'managed-openai-key'),
      translateBatch: vi
        .fn()
        .mockResolvedValueOnce({
          rawText: '{"common.welcome":"Bonjour","common.bye":"Au revoir"}',
          inputTokens: 12,
          outputTokens: 6
        })
        .mockResolvedValueOnce({
          rawText: '{"common.welcome":"Hallo","common.bye":"Tschuss"}',
          inputTokens: 14,
          outputTokens: 7
        }),
      persistDraftTranslations: vi.fn(async () => {}),
      markCompleted: vi.fn(async () => {}),
      createBillingEntry: vi.fn(async () => {}),
      createAuditEvent: vi.fn(async () => {}),
      markFailed: vi.fn(async () => {})
    };

    const result = await executeAiJob('job-1', deps);

    expect(result).toEqual({
      jobId: 'job-1',
      status: 'completed',
      totalInputTokens: 26,
      totalOutputTokens: 13
    });

    expect(deps.markRunning).toHaveBeenCalledWith('job-1');
    expect(deps.resolveApiKey).toHaveBeenCalledWith({
      mode: 'managed',
      provider: 'openai',
      organizationId: 'org-1'
    });
    expect(deps.translateBatch).toHaveBeenCalledTimes(2);
    expect(deps.translateBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'managed-openai-key'
      })
    );
    expect(deps.persistDraftTranslations).toHaveBeenCalledTimes(2);
    expect(deps.markCompleted).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: 'job-1',
        totalInputTokens: 26,
        totalOutputTokens: 13
      })
    );
    expect(deps.createBillingEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        mode: 'managed',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        units: 39
      })
    );
    expect(deps.createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        action: 'ai_job.started',
        targetType: 'ai_job',
        targetId: 'job-1'
      })
    );
    expect(deps.createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        action: 'ai_job.completed',
        targetType: 'ai_job',
        targetId: 'job-1'
      })
    );
    expect(deps.markFailed).not.toHaveBeenCalled();
  });

  it('marks job failed when provider translation throws', async () => {
    const deps = {
      getQueuedJob: vi.fn(async () => ({
        id: 'job-2',
        projectId: 'project-1',
        organizationId: 'org-1',
        initiatedByUserId: null,
        billingMode: 'managed' as const,
        status: 'queued' as const,
        provider: 'openai' as const,
        model: 'gpt-4.1-mini',
        sourceLocale: 'en',
        targetLocales: ['fr']
      })),
      markRunning: vi.fn(async () => {}),
      getSourceKeys: vi.fn(async () => [
        { id: 'tk-1', namespace: 'common', key: 'welcome', sourceText: 'Hello' }
      ]),
      resolveApiKey: vi.fn(async () => 'managed-openai-key'),
      translateBatch: vi.fn(async () => {
        throw new Error('provider_unavailable');
      }),
      persistDraftTranslations: vi.fn(async () => {}),
      markCompleted: vi.fn(async () => {}),
      createBillingEntry: vi.fn(async () => {}),
      createAuditEvent: vi.fn(async () => {}),
      markFailed: vi.fn(async () => {})
    };

    await expect(executeAiJob('job-2', deps)).rejects.toThrow('provider_unavailable');

    expect(deps.markFailed).toHaveBeenCalledWith('job-2', 'provider_unavailable');
    expect(deps.createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        action: 'ai_job.failed',
        targetType: 'ai_job',
        targetId: 'job-2'
      })
    );
    expect(deps.markCompleted).not.toHaveBeenCalled();
    expect(deps.createBillingEntry).not.toHaveBeenCalled();
  });
});

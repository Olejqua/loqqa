import { prisma } from '@/lib/db/prisma-client';
import { createAiProviderAdapter } from '@/lib/ai/providers';
import { createApiKeyResolver } from '@/lib/ai/providers/api-key-resolver';
import type { Prisma } from '@prisma/client';

import type { AiProviderAdapter, AiProviderName, AiTranslationMode } from '../providers/types';

type SourceKey = {
  id: string;
  namespace: string;
  key: string;
  sourceText: string;
};

type QueuedAiJob = {
  id: string;
  projectId: string;
  organizationId: string;
  initiatedByUserId: string | null;
  billingMode: AiTranslationMode;
  status: 'queued' | 'running' | 'failed' | 'completed';
  provider: AiProviderName;
  model: string;
  sourceLocale: string;
  targetLocales: string[];
};

type ExecuteAiJobDeps = {
  getQueuedJob: (jobId: string) => Promise<QueuedAiJob | null>;
  markRunning: (jobId: string) => Promise<void>;
  getSourceKeys: (projectId: string) => Promise<SourceKey[]>;
  resolveApiKey: (input: {
    mode: AiTranslationMode;
    provider: AiProviderName;
    organizationId: string;
  }) => Promise<string>;
  translateBatch: AiProviderAdapter['translateBatch'];
  persistDraftTranslations: (input: {
    projectId: string;
    targetLocale: string;
    sourceKeys: SourceKey[];
    rawText: string;
  }) => Promise<void>;
  markCompleted: (input: {
    jobId: string;
    totalInputTokens: number;
    totalOutputTokens: number;
    estimatedCostUsd: number;
  }) => Promise<void>;
  createBillingEntry: (input: {
    organizationId: string;
    projectId: string;
    mode: AiTranslationMode;
    provider: string;
    model: string;
    units: number;
    amountUsd: number;
    metadata?: Prisma.InputJsonValue;
  }) => Promise<void>;
  createAuditEvent: (input: {
    organizationId: string;
    projectId: string;
    actorUserId?: string | null;
    action: string;
    targetType: string;
    targetId?: string;
    payload?: Prisma.InputJsonValue;
  }) => Promise<void>;
  markFailed: (jobId: string, errorMessage: string) => Promise<void>;
};

function estimateCostUsd(totalInputTokens: number, totalOutputTokens: number): number {
  const usdPerToken = 0.000001;
  return Number(((totalInputTokens + totalOutputTokens) * usdPerToken).toFixed(6));
}

function parseTranslations(rawText: string): Record<string, string> {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('invalid_translation_json');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('invalid_translation_json');
  }

  const record: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'string') {
      record[key] = value;
    }
  }

  return record;
}

async function getQueuedJob(jobId: string): Promise<QueuedAiJob | null> {
  const job = await prisma.aiJob.findUnique({
    where: {
      id: jobId
    },
    select: {
      id: true,
      projectId: true,
      provider: true,
      model: true,
      sourceLocale: true,
      targetLocales: true,
      initiatedByUserId: true,
      status: true,
      project: {
        select: {
          organizationId: true,
          billingMode: true
        }
      }
    }
  });

  if (!job || !job.project) {
    return null;
  }

  return {
    id: job.id,
    projectId: job.projectId,
    organizationId: job.project.organizationId,
    initiatedByUserId: job.initiatedByUserId,
    billingMode: job.project.billingMode,
    status: job.status,
    provider: job.provider as AiProviderName,
    model: job.model,
    sourceLocale: job.sourceLocale,
    targetLocales: job.targetLocales
  };
}

async function markRunning(jobId: string): Promise<void> {
  await prisma.aiJob.update({
    where: {
      id: jobId
    },
    data: {
      status: 'running',
      errorMessage: null
    }
  });
}

async function getSourceKeys(projectId: string): Promise<SourceKey[]> {
  const keys = await prisma.translationKey.findMany({
    where: {
      projectId
    },
    select: {
      id: true,
      namespace: true,
      key: true,
      sourceText: true
    },
    orderBy: [{ namespace: 'asc' }, { key: 'asc' }],
    take: 500
  });

  return keys;
}

async function persistDraftTranslations(input: {
  projectId: string;
  targetLocale: string;
  sourceKeys: SourceKey[];
  rawText: string;
}): Promise<void> {
  const translated = parseTranslations(input.rawText);

  for (const sourceKey of input.sourceKeys) {
    const lookupKey = `${sourceKey.namespace}.${sourceKey.key}`;
    const value = translated[lookupKey];
    if (typeof value !== 'string') {
      continue;
    }

    await prisma.translation.upsert({
      where: {
        translationKeyId_language: {
          translationKeyId: sourceKey.id,
          language: input.targetLocale
        }
      },
      create: {
        translationKeyId: sourceKey.id,
        language: input.targetLocale,
        value,
        status: 'ai_draft'
      },
      update: {
        value,
        status: 'ai_draft'
      }
    });
  }
}

async function markCompleted(input: {
  jobId: string;
  totalInputTokens: number;
  totalOutputTokens: number;
  estimatedCostUsd: number;
}): Promise<void> {
  await prisma.aiJob.update({
    where: {
      id: input.jobId
    },
    data: {
      status: 'completed',
      totalInputTokens: input.totalInputTokens,
      totalOutputTokens: input.totalOutputTokens,
      estimatedCostUsd: input.estimatedCostUsd
    }
  });
}

async function createBillingEntry(input: {
  organizationId: string;
  projectId: string;
  mode: AiTranslationMode;
  provider: string;
  model: string;
  units: number;
  amountUsd: number;
  metadata?: Prisma.InputJsonValue;
}): Promise<void> {
  await prisma.billingLedger.create({
    data: {
      organizationId: input.organizationId,
      projectId: input.projectId,
      mode: input.mode,
      provider: input.provider,
      model: input.model,
      units: input.units,
      amountUsd: input.amountUsd,
      metadata: input.metadata
    }
  });
}

async function markFailed(jobId: string, errorMessage: string): Promise<void> {
  await prisma.aiJob.update({
    where: {
      id: jobId
    },
    data: {
      status: 'failed',
      errorMessage
    }
  });
}

async function createAuditEvent(input: {
  organizationId: string;
  projectId: string;
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId?: string;
  payload?: Prisma.InputJsonValue;
}): Promise<void> {
  await prisma.auditEvent.create({
    data: {
      organizationId: input.organizationId,
      projectId: input.projectId,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      payload: input.payload
    }
  });
}

const providerAdapter = createAiProviderAdapter();
const apiKeyResolver = createApiKeyResolver();

const defaultDeps: ExecuteAiJobDeps = {
  getQueuedJob,
  markRunning,
  getSourceKeys,
  resolveApiKey: (input) => apiKeyResolver.resolve(input),
  translateBatch: providerAdapter.translateBatch,
  persistDraftTranslations,
  markCompleted,
  createBillingEntry,
  createAuditEvent,
  markFailed
};

export async function executeAiJob(jobId: string, deps: ExecuteAiJobDeps = defaultDeps) {
  const job = await deps.getQueuedJob(jobId);
  if (!job) {
    throw new Error('ai_job_not_found');
  }

  if (job.status !== 'queued') {
    throw new Error('ai_job_not_queued');
  }

  await deps.markRunning(jobId);
  await deps.createAuditEvent({
    organizationId: job.organizationId,
    projectId: job.projectId,
    actorUserId: job.initiatedByUserId,
    action: 'ai_job.started',
    targetType: 'ai_job',
    targetId: jobId,
    payload: {
      provider: job.provider,
      model: job.model,
      sourceLocale: job.sourceLocale,
      targetLocales: job.targetLocales,
      mode: job.billingMode
    }
  });

  try {
    const sourceKeys = await deps.getSourceKeys(job.projectId);

    if (sourceKeys.length === 0) {
      await deps.markCompleted({
        jobId,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        estimatedCostUsd: 0
      });
      await deps.createAuditEvent({
        organizationId: job.organizationId,
        projectId: job.projectId,
        actorUserId: job.initiatedByUserId,
        action: 'ai_job.completed',
        targetType: 'ai_job',
        targetId: jobId,
        payload: {
          totalInputTokens: 0,
          totalOutputTokens: 0,
          estimatedCostUsd: 0
        }
      });

      return {
        jobId,
        status: 'completed' as const,
        totalInputTokens: 0,
        totalOutputTokens: 0
      };
    }

    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    const apiKey = await deps.resolveApiKey({
      mode: job.billingMode,
      provider: job.provider,
      organizationId: job.organizationId
    });

    for (const targetLocale of job.targetLocales) {
      const translation = await deps.translateBatch({
        provider: job.provider,
        model: job.model,
        sourceLocale: job.sourceLocale,
        targetLocale,
        mode: job.billingMode,
        apiKey,
        input: sourceKeys.map((sourceKey) => ({
          key: `${sourceKey.namespace}.${sourceKey.key}`,
          sourceText: sourceKey.sourceText
        }))
      });

      totalInputTokens += translation.inputTokens;
      totalOutputTokens += translation.outputTokens;

      await deps.persistDraftTranslations({
        projectId: job.projectId,
        targetLocale,
        sourceKeys,
        rawText: translation.rawText
      });
    }

    const estimatedCostUsd = estimateCostUsd(totalInputTokens, totalOutputTokens);

    await deps.markCompleted({
      jobId,
      totalInputTokens,
      totalOutputTokens,
      estimatedCostUsd
    });

    await deps.createBillingEntry({
      organizationId: job.organizationId,
      projectId: job.projectId,
      mode: job.billingMode,
      provider: job.provider,
      model: job.model,
      units: totalInputTokens + totalOutputTokens,
      amountUsd: estimatedCostUsd,
      metadata: {
        jobId,
        totalInputTokens,
        totalOutputTokens
      }
    });
    await deps.createAuditEvent({
      organizationId: job.organizationId,
      projectId: job.projectId,
      actorUserId: job.initiatedByUserId,
      action: 'ai_job.completed',
      targetType: 'ai_job',
      targetId: jobId,
      payload: {
        provider: job.provider,
        model: job.model,
        totalInputTokens,
        totalOutputTokens,
        estimatedCostUsd
      }
    });

    return {
      jobId,
      status: 'completed' as const,
      totalInputTokens,
      totalOutputTokens
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ai_job_execution_failed';
    await deps.markFailed(jobId, message);
    try {
      await deps.createAuditEvent({
        organizationId: job.organizationId,
        projectId: job.projectId,
        actorUserId: job.initiatedByUserId,
        action: 'ai_job.failed',
        targetType: 'ai_job',
        targetId: jobId,
        payload: {
          provider: job.provider,
          model: job.model,
          errorMessage: message
        }
      });
    } catch {
      // Do not mask original AI execution error.
    }
    throw error;
  }
}

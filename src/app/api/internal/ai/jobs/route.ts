import { prisma } from '@/lib/db/prisma-client';

type CreateAiJobPayload = {
  projectId: string;
  provider: string;
  model: string;
  sourceLocale: string;
  targetLocales: string[];
  initiatedByUserId?: string;
};

type ProjectForJob = {
  id: string;
  billingMode: 'managed' | 'byok';
  organizationId: string;
};

type Deps = {
  getProjectForJob: (projectId: string) => Promise<ProjectForJob | null>;
  createAiJob: (payload: CreateAiJobPayload) => Promise<{ id: string; status: string }>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parsePayload(payload: any): CreateAiJobPayload | null {
  if (!isNonEmptyString(payload?.projectId)) return null;
  if (!isNonEmptyString(payload?.provider)) return null;
  if (!isNonEmptyString(payload?.model)) return null;
  if (!isNonEmptyString(payload?.sourceLocale)) return null;

  if (!Array.isArray(payload?.targetLocales) || payload.targetLocales.length === 0) {
    return null;
  }

  const targetLocales = payload.targetLocales.filter((locale: unknown): locale is string =>
    isNonEmptyString(locale)
  );

  if (targetLocales.length === 0) {
    return null;
  }

  return {
    projectId: payload.projectId,
    provider: payload.provider,
    model: payload.model,
    sourceLocale: payload.sourceLocale,
    targetLocales,
    ...(isNonEmptyString(payload?.initiatedByUserId)
      ? { initiatedByUserId: payload.initiatedByUserId }
      : {})
  };
}

async function getProjectForJob(projectId: string): Promise<ProjectForJob | null> {
  const project = await prisma.project.findUnique({
    where: {
      id: projectId
    },
    select: {
      id: true,
      billingMode: true,
      organizationId: true
    }
  });

  if (!project) {
    return null;
  }

  return {
    id: project.id,
    billingMode: project.billingMode,
    organizationId: project.organizationId
  };
}

async function createAiJob(payload: CreateAiJobPayload): Promise<{ id: string; status: string }> {
  const job = await prisma.aiJob.create({
    data: {
      projectId: payload.projectId,
      provider: payload.provider,
      model: payload.model,
      sourceLocale: payload.sourceLocale,
      targetLocales: payload.targetLocales,
      initiatedByUserId: payload.initiatedByUserId,
      status: 'queued'
    },
    select: {
      id: true,
      status: true
    }
  });

  return {
    id: job.id,
    status: job.status
  };
}

const defaultDeps: Deps = {
  getProjectForJob,
  createAiJob
};

export async function handleAiJobCreate(request: Request, deps: Deps = defaultDeps) {
  try {
    const payload = await request.json();
    const parsed = parsePayload(payload);

    if (!parsed) {
      return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
    }

    const project = await deps.getProjectForJob(parsed.projectId);
    if (!project) {
      return Response.json({ ok: false, error: 'project_not_found' }, { status: 404 });
    }

    const job = await deps.createAiJob(parsed);

    return Response.json({
      ok: true,
      jobId: job.id,
      status: job.status
    });
  } catch (error) {
    console.error('ai job create failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function POST(request: Request) {
  return handleAiJobCreate(request);
}

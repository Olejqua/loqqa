import { executeAiJob } from '@/lib/ai/jobs/execute-job';

type Deps = {
  executeAiJob: (jobId: string) => Promise<{
    jobId: string;
    status: 'completed';
    totalInputTokens: number;
    totalOutputTokens: number;
  }>;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const defaultDeps: Deps = {
  executeAiJob
};

export async function handleAiJobRun(request: Request, deps: Deps = defaultDeps) {
  try {
    const payload = await request.json();
    const jobId = payload?.jobId;

    if (!isNonEmptyString(jobId)) {
      return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
    }

    const result = await deps.executeAiJob(jobId);

    return Response.json({
      ok: true,
      jobId: result.jobId,
      status: result.status,
      totalInputTokens: result.totalInputTokens,
      totalOutputTokens: result.totalOutputTokens
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ai_job_run_failed';

    if (message === 'ai_job_not_found') {
      return Response.json({ ok: false, error: message }, { status: 404 });
    }

    if (message === 'ai_job_not_queued') {
      return Response.json({ ok: false, error: message }, { status: 409 });
    }

    console.error('ai job run failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function POST(request: Request) {
  return handleAiJobRun(request);
}

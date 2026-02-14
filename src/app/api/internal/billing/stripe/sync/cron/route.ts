import { runStripeBillingSyncBatch } from '@/app/api/internal/billing/stripe/sync/batch/route';

type Deps = {
  runBatchSync: (limit: number) => Promise<{ processed: number; synced: number; failed: number }>;
  cronSecret?: string;
};

const defaultDeps: Deps = {
  runBatchSync: (limit) => runStripeBillingSyncBatch(limit)
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export async function handleStripeBillingSyncCron(request: Request, deps: Deps = defaultDeps) {
  const expectedSecret = deps.cronSecret ?? process.env.BILLING_SYNC_CRON_SECRET;
  if (!isNonEmptyString(expectedSecret)) {
    return Response.json({ ok: false, error: 'cron_secret_missing' }, { status: 500 });
  }

  const providedSecret = request.headers.get('x-cron-secret');
  if (!isNonEmptyString(providedSecret) || providedSecret !== expectedSecret) {
    return Response.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const limitValue = typeof payload.limit === 'number' ? payload.limit : 50;
  const limit = Math.max(1, Math.min(100, Math.floor(limitValue)));

  const result = await deps.runBatchSync(limit);

  return Response.json({
    ok: true,
    ...result
  });
}

export async function POST(request: Request) {
  return handleStripeBillingSyncCron(request);
}

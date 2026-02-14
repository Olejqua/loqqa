import type { Prisma } from '@prisma/client';

import { prisma } from '@/lib/db/prisma-client';
import { syncBillingLedgerEntryToStripe } from '@/lib/billing/stripe-metering';
import { shouldRetryStripeSync } from '@/lib/billing/stripe-sync-retry';

type BillingLedgerEntry = {
  id: string;
  mode: 'managed' | 'byok';
  provider: string;
  model: string | null;
  units: number;
  amountUsd: number;
  createdAt: Date;
  metadata: Prisma.JsonValue | null;
  nextAttempts: number;
};

type Deps = {
  listRetryableLedgerEntries: (input: { limit: number; now: Date }) => Promise<BillingLedgerEntry[]>;
  syncLedgerToStripe: (input: { ledger: BillingLedgerEntry; stripeSecretKey: string }) => Promise<{
    eventName: string;
    idempotencyKey: string;
  }>;
  markLedgerSyncStatus: (
    ledgerId: string,
    details: {
      status: 'synced' | 'failed';
      attempts: number;
      eventName?: string;
      idempotencyKey?: string;
      message?: string;
    }
  ) => Promise<void>;
  stripeSecretKey?: string;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!isObject(value)) {
    return {};
  }

  return value;
}

async function listRetryableLedgerEntries(input: { limit: number; now: Date }): Promise<BillingLedgerEntry[]> {
  const rows = await prisma.billingLedger.findMany({
    orderBy: [{ createdAt: 'asc' }],
    take: Math.max(1, Math.min(200, input.limit)),
    select: {
      id: true,
      mode: true,
      provider: true,
      model: true,
      units: true,
      amountUsd: true,
      createdAt: true,
      metadata: true
    }
  });

  const result: BillingLedgerEntry[] = [];

  for (const row of rows) {
    const decision = shouldRetryStripeSync(row.metadata, input.now);
    if (!decision.retry) {
      continue;
    }

    result.push({
      id: row.id,
      mode: row.mode,
      provider: row.provider,
      model: row.model,
      units: row.units,
      amountUsd: Number(row.amountUsd),
      createdAt: row.createdAt,
      metadata: row.metadata,
      nextAttempts: decision.nextAttempts
    });
  }

  return result;
}

async function markLedgerSyncStatus(
  ledgerId: string,
  details: {
    status: 'synced' | 'failed';
    attempts: number;
    eventName?: string;
    idempotencyKey?: string;
    message?: string;
  }
): Promise<void> {
  const existing = await prisma.billingLedger.findUnique({
    where: {
      id: ledgerId
    },
    select: {
      metadata: true
    }
  });

  const metadata = asRecord(existing?.metadata ?? null);

  await prisma.billingLedger.update({
    where: {
      id: ledgerId
    },
    data: {
      metadata: {
        ...metadata,
        stripeSync: {
          ...details,
          syncedAt: new Date().toISOString()
        }
      }
    }
  });
}

const defaultDeps: Deps = {
  listRetryableLedgerEntries,
  syncLedgerToStripe: async (input) =>
    syncBillingLedgerEntryToStripe({
      entry: input.ledger,
      secretKey: input.stripeSecretKey
    }),
  markLedgerSyncStatus
};

export async function runStripeBillingSyncBatch(
  limit: number,
  deps: Deps = defaultDeps
): Promise<{ processed: number; synced: number; failed: number }> {
  const stripeSecretKey = deps.stripeSecretKey ?? process.env.STRIPE_SECRET_KEY;
  if (!isNonEmptyString(stripeSecretKey)) {
    throw new Error('stripe_secret_key_missing');
  }

  const now = new Date();
  const normalizedLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const entries = await deps.listRetryableLedgerEntries({ limit: normalizedLimit, now });

  let synced = 0;
  let failed = 0;

  for (const entry of entries) {
    try {
      const result = await deps.syncLedgerToStripe({
        ledger: entry,
        stripeSecretKey
      });
      await deps.markLedgerSyncStatus(entry.id, {
        status: 'synced',
        attempts: entry.nextAttempts,
        eventName: result.eventName,
        idempotencyKey: result.idempotencyKey
      });
      synced += 1;
    } catch (error) {
      await deps.markLedgerSyncStatus(entry.id, {
        status: 'failed',
        attempts: entry.nextAttempts,
        message: (error as Error).message
      });
      failed += 1;
    }
  }

  return {
    processed: entries.length,
    synced,
    failed
  };
}

export async function handleStripeBillingSyncBatch(request: Request, deps: Deps = defaultDeps) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const limitValue = typeof payload.limit === 'number' ? payload.limit : 20;

  try {
    const result = await runStripeBillingSyncBatch(limitValue, deps);
    return Response.json({
      ok: true,
      ...result
    });
  } catch (error) {
    if ((error as Error).message === 'stripe_secret_key_missing') {
      return Response.json({ ok: false, error: 'stripe_secret_key_missing' }, { status: 500 });
    }

    throw error;
  }
}

export async function POST(request: Request) {
  return handleStripeBillingSyncBatch(request);
}

import type { Prisma } from '@prisma/client';

import { prisma } from '@/lib/db/prisma-client';
import { syncBillingLedgerEntryToStripe } from '@/lib/billing/stripe-metering';

type BillingLedgerEntry = {
  id: string;
  mode: 'managed' | 'byok';
  provider: string;
  model: string | null;
  units: number;
  amountUsd: number;
  createdAt: Date;
  metadata: Prisma.JsonValue | null;
};

type Deps = {
  getBillingLedger: (ledgerId: string) => Promise<BillingLedgerEntry | null>;
  syncLedgerToStripe: (input: { ledger: BillingLedgerEntry; stripeSecretKey: string }) => Promise<{
    eventName: string;
    idempotencyKey: string;
  }>;
  markLedgerSyncStatus: (
    ledgerId: string,
    details: {
      status: 'synced' | 'failed';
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

function asRecord(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

async function getBillingLedger(ledgerId: string): Promise<BillingLedgerEntry | null> {
  const row = await prisma.billingLedger.findUnique({
    where: {
      id: ledgerId
    },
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

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    mode: row.mode,
    provider: row.provider,
    model: row.model,
    units: row.units,
    amountUsd: Number(row.amountUsd),
    createdAt: row.createdAt,
    metadata: row.metadata
  };
}

async function markLedgerSyncStatus(
  ledgerId: string,
  details: {
    status: 'synced' | 'failed';
    eventName?: string;
    idempotencyKey?: string;
    message?: string;
  }
) {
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
  getBillingLedger,
  syncLedgerToStripe: async (input) =>
    syncBillingLedgerEntryToStripe({
      entry: input.ledger,
      secretKey: input.stripeSecretKey
    }),
  markLedgerSyncStatus
};

export async function handleStripeBillingSync(request: Request, deps: Deps = defaultDeps) {
  const payload = await request.json();
  const ledgerId = payload?.ledgerId;

  if (!isNonEmptyString(ledgerId)) {
    return Response.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
  }

  const ledger = await deps.getBillingLedger(ledgerId.trim());
  if (!ledger) {
    return Response.json({ ok: false, error: 'billing_ledger_not_found' }, { status: 404 });
  }

  const stripeSecretKey = deps.stripeSecretKey ?? process.env.STRIPE_SECRET_KEY;
  if (!isNonEmptyString(stripeSecretKey)) {
    return Response.json({ ok: false, error: 'stripe_secret_key_missing' }, { status: 500 });
  }

  try {
    const synced = await deps.syncLedgerToStripe({
      ledger,
      stripeSecretKey
    });

    await deps.markLedgerSyncStatus(ledger.id, {
      status: 'synced',
      eventName: synced.eventName,
      idempotencyKey: synced.idempotencyKey
    });

    return Response.json({
      ok: true,
      ledgerId: ledger.id,
      synced: true,
      eventName: synced.eventName
    });
  } catch (error) {
    await deps.markLedgerSyncStatus(ledger.id, {
      status: 'failed',
      message: (error as Error).message
    });

    return Response.json({ ok: false, error: 'stripe_sync_failed' }, { status: 502 });
  }
}

export async function POST(request: Request) {
  return handleStripeBillingSync(request);
}

import type { Prisma } from '@prisma/client';

type LedgerMode = 'managed' | 'byok';

type BillingLedgerForStripe = {
  id: string;
  mode: LedgerMode;
  provider: string;
  model: string | null;
  units: number;
  amountUsd: number;
  createdAt: Date;
  metadata: Prisma.JsonValue | null;
};

type StripeMeterEvent = {
  eventName: string;
  idempotencyKey: string;
  payload: Record<string, string>;
  timestamp: number;
};

function asRecord(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function getDefaultMeterEventName(mode: LedgerMode): string {
  return mode === 'managed' ? 'ai_tokens_managed' : 'ai_operations_byok';
}

export function mapBillingLedgerToStripeMeterEvent(input: BillingLedgerForStripe): StripeMeterEvent {
  const metadata = asRecord(input.metadata);
  const stripeCustomerId = metadata.stripeCustomerId;
  if (typeof stripeCustomerId !== 'string' || stripeCustomerId.trim().length === 0) {
    throw new Error('stripe_customer_id_missing');
  }

  const eventNameCandidate = metadata.stripeMeterEventName;
  const eventName =
    typeof eventNameCandidate === 'string' && eventNameCandidate.trim().length > 0
      ? eventNameCandidate
      : getDefaultMeterEventName(input.mode);

  const payload: Record<string, string> = {
    stripe_customer_id: stripeCustomerId,
    value: String(Math.max(1, input.units)),
    provider: input.provider,
    mode: input.mode,
    model: input.model ?? 'unknown',
    amount_usd: String(input.amountUsd),
    ledger_id: input.id
  };

  return {
    eventName,
    idempotencyKey: `billing_ledger:${input.id}`,
    payload,
    timestamp: Math.floor(input.createdAt.getTime() / 1000)
  };
}

type StripeSyncInput = {
  secretKey: string;
  event: StripeMeterEvent;
};

type StripeSyncResult = {
  eventName: string;
  idempotencyKey: string;
};

export async function sendStripeMeterEvent(input: StripeSyncInput): Promise<StripeSyncResult> {
  const body = new URLSearchParams();
  body.set('event_name', input.event.eventName);

  for (const [key, value] of Object.entries(input.event.payload)) {
    body.set(`payload[${key}]`, value);
  }

  body.set('timestamp', String(input.event.timestamp));

  const response = await fetch('https://api.stripe.com/v1/billing/meter_events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': input.event.idempotencyKey
    },
    body: body.toString()
  });

  if (!response.ok) {
    throw new Error(`stripe_api_error:${response.status}`);
  }

  return {
    eventName: input.event.eventName,
    idempotencyKey: input.event.idempotencyKey
  };
}

type SyncBillingLedgerInput = {
  entry: BillingLedgerForStripe;
  secretKey: string;
  sendEvent?: (input: StripeSyncInput) => Promise<StripeSyncResult>;
};

export async function syncBillingLedgerEntryToStripe(input: SyncBillingLedgerInput): Promise<StripeSyncResult> {
  const event = mapBillingLedgerToStripeMeterEvent(input.entry);
  const sendEvent = input.sendEvent ?? sendStripeMeterEvent;
  return sendEvent({
    secretKey: input.secretKey,
    event
  });
}

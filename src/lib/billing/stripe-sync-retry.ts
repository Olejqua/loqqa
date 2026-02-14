import type { Prisma } from '@prisma/client';

type RetryDecision =
  | { retry: true; nextAttempts: number }
  | { retry: false; reason: 'max_attempts_reached' | 'backoff_not_elapsed' | 'already_synced' };

type StripeSyncMetadata = {
  status?: 'synced' | 'failed';
  attempts?: number;
  syncedAt?: string;
};

function asRecord(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function getStripeSyncMetadata(metadata: Prisma.JsonValue | null): StripeSyncMetadata {
  const record = asRecord(metadata);
  const stripeSyncRaw = record.stripeSync;

  if (!stripeSyncRaw || typeof stripeSyncRaw !== 'object' || Array.isArray(stripeSyncRaw)) {
    return {};
  }

  return stripeSyncRaw as StripeSyncMetadata;
}

function getBackoffMinutes(attempts: number): number {
  return Math.min(120, 5 * 2 ** Math.max(0, attempts - 1));
}

export function shouldRetryStripeSync(metadata: Prisma.JsonValue | null, now: Date): RetryDecision {
  const stripeSync = getStripeSyncMetadata(metadata);

  if (stripeSync.status === 'synced') {
    return { retry: false, reason: 'already_synced' };
  }

  const attempts = typeof stripeSync.attempts === 'number' ? stripeSync.attempts : 0;
  if (attempts >= 5) {
    return { retry: false, reason: 'max_attempts_reached' };
  }

  if (stripeSync.status === 'failed' && typeof stripeSync.syncedAt === 'string') {
    const lastAttemptAt = Date.parse(stripeSync.syncedAt);
    if (!Number.isNaN(lastAttemptAt)) {
      const elapsedMinutes = (now.getTime() - lastAttemptAt) / 60000;
      const requiredBackoff = getBackoffMinutes(attempts);
      if (elapsedMinutes < requiredBackoff) {
        return { retry: false, reason: 'backoff_not_elapsed' };
      }
    }
  }

  return { retry: true, nextAttempts: attempts + 1 };
}

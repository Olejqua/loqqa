import { describe, expect, it } from 'vitest';

import { shouldRetryStripeSync } from '@/lib/billing/stripe-sync-retry';

describe('shouldRetryStripeSync', () => {
  it('retries failed sync after backoff window', () => {
    const now = new Date('2026-02-14T12:00:00.000Z');

    const result = shouldRetryStripeSync(
      {
        stripeSync: {
          status: 'failed',
          attempts: 1,
          syncedAt: '2026-02-14T11:40:00.000Z'
        }
      },
      now
    );

    expect(result).toEqual({ retry: true, nextAttempts: 2 });
  });

  it('does not retry when max attempts reached', () => {
    const now = new Date('2026-02-14T12:00:00.000Z');

    const result = shouldRetryStripeSync(
      {
        stripeSync: {
          status: 'failed',
          attempts: 5,
          syncedAt: '2026-02-14T10:00:00.000Z'
        }
      },
      now
    );

    expect(result).toEqual({ retry: false, reason: 'max_attempts_reached' });
  });

  it('does not retry before backoff window', () => {
    const now = new Date('2026-02-14T12:00:00.000Z');

    const result = shouldRetryStripeSync(
      {
        stripeSync: {
          status: 'failed',
          attempts: 2,
          syncedAt: '2026-02-14T11:57:00.000Z'
        }
      },
      now
    );

    expect(result).toEqual({ retry: false, reason: 'backoff_not_elapsed' });
  });

  it('retries entries with no sync metadata', () => {
    const now = new Date('2026-02-14T12:00:00.000Z');
    const result = shouldRetryStripeSync({}, now);

    expect(result).toEqual({ retry: true, nextAttempts: 1 });
  });
});

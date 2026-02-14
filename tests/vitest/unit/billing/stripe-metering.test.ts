import { describe, expect, it } from 'vitest';

import { mapBillingLedgerToStripeMeterEvent } from '@/lib/billing/stripe-metering';

describe('mapBillingLedgerToStripeMeterEvent', () => {
  it('maps billing ledger entry into stripe meter event payload', () => {
    const result = mapBillingLedgerToStripeMeterEvent({
      id: 'ledger-1',
      mode: 'managed',
      provider: 'openai',
      model: 'gpt-4.1-mini',
      units: 42,
      amountUsd: 0.12,
      createdAt: new Date('2026-02-14T10:00:00.000Z'),
      metadata: {
        stripeCustomerId: 'cus_123',
        stripeMeterEventName: 'ai_tokens'
      }
    });

    expect(result).toEqual({
      idempotencyKey: 'billing_ledger:ledger-1',
      eventName: 'ai_tokens',
      payload: {
        stripe_customer_id: 'cus_123',
        value: '42',
        provider: 'openai',
        mode: 'managed',
        model: 'gpt-4.1-mini',
        amount_usd: '0.12',
        ledger_id: 'ledger-1'
      },
      timestamp: 1771063200
    });
  });

  it('throws when stripe customer id is missing', () => {
    expect(() =>
      mapBillingLedgerToStripeMeterEvent({
        id: 'ledger-1',
        mode: 'managed',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        units: 1,
        amountUsd: 0,
        createdAt: new Date('2026-02-14T10:00:00.000Z'),
        metadata: {}
      })
    ).toThrowError('stripe_customer_id_missing');
  });
});

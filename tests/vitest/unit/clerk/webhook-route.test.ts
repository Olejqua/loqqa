import { describe, expect, it, vi } from 'vitest';

import { handleClerkWebhook } from '../../../../src/app/api/internal/clerk/webhook/route';

describe('handleClerkWebhook', () => {
  it('returns ok response for verified and handled event', async () => {
    const verifyWebhookFn = vi.fn(async () => ({ type: 'user.created', data: { id: 'u1' } }));
    const applyEvent = vi.fn(async () => ({ handled: true }));

    const response = await handleClerkWebhook(new Request('http://localhost/api/internal/clerk/webhook', { method: 'POST' }), {
      verifyWebhookFn,
      applyEvent,
      prismaClient: { marker: 'db' } as any
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, handled: true });
    expect(verifyWebhookFn).toHaveBeenCalledTimes(1);
    expect(applyEvent).toHaveBeenCalledWith({ marker: 'db' }, { type: 'user.created', data: { id: 'u1' } });
  });

  it('returns 400 when webhook verification fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const verifyWebhookFn = vi.fn(async () => {
      throw new Error('invalid signature');
    });

    const response = await handleClerkWebhook(new Request('http://localhost/api/internal/clerk/webhook', { method: 'POST' }), {
      verifyWebhookFn,
      applyEvent: vi.fn(),
      prismaClient: {} as any
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false });
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    consoleErrorSpy.mockRestore();
  });
});

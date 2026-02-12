import { verifyWebhook } from '@clerk/nextjs/webhooks';
import type { NextRequest } from 'next/server';

import { prisma } from '@/lib/db/prisma-client';
import { applyClerkWebhookEvent } from '@/lib/clerk/webhook-events';

export async function POST(request: NextRequest) {
  try {
    const event = await verifyWebhook(request);
    const result = await applyClerkWebhookEvent(prisma, event);

    return Response.json({ ok: true, handled: result.handled });
  } catch (error) {
    console.error('clerk webhook processing failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

import { verifyWebhook } from '@clerk/nextjs/webhooks';
import type { NextRequest } from 'next/server';

import { prisma } from '@/lib/db/prisma-client';
import { applyClerkWebhookEvent } from '@/lib/clerk/webhook-events';

type ClerkWebhookHandlerDeps = {
  verifyWebhookFn: (request: Request) => Promise<any>;
  applyEvent: typeof applyClerkWebhookEvent;
  prismaClient: typeof prisma;
};

const defaultDeps: ClerkWebhookHandlerDeps = {
  verifyWebhookFn: (request: Request) => verifyWebhook(request as NextRequest),
  applyEvent: applyClerkWebhookEvent,
  prismaClient: prisma
};

export async function handleClerkWebhook(
  request: Request,
  deps: ClerkWebhookHandlerDeps = defaultDeps
) {
  const { verifyWebhookFn, applyEvent, prismaClient } = deps;

  try {
    const event = await verifyWebhookFn(request);
    const result = await applyEvent(prismaClient, event);

    return Response.json({ ok: true, handled: result.handled });
  } catch (error) {
    console.error('clerk webhook processing failed', error);
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  return handleClerkWebhook(request);
}

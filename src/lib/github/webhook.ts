import { createHmac, timingSafeEqual } from 'node:crypto';

import { getGithubConfig } from './config';
import { createGithubClient } from './client';
import { importLocaleFilesFromPush } from './import-locale-files';
import { prisma } from '@/lib/db/prisma-client';

type DeliveryUpsertResult = {
  alreadyProcessed: boolean;
};

type HandleContext = {
  deliveryId: string;
  eventType: string;
};

type HandleGithubWebhookDeps = {
  verifySignature: (payload: string, signatureHeader: string) => Promise<boolean>;
  upsertDelivery: (context: HandleContext) => Promise<DeliveryUpsertResult>;
  onPushEvent: (eventPayload: any, context: HandleContext) => Promise<void>;
  onInstallationEvent: (eventPayload: any, context: HandleContext) => Promise<void>;
};

async function verifyGithubSignature(payload: string, signatureHeader: string): Promise<boolean> {
  const { webhookSecret } = getGithubConfig();

  if (!signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const expected = `sha256=${createHmac('sha256', webhookSecret).update(payload).digest('hex')}`;
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(signatureHeader);

  if (expectedBuffer.length !== providedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, providedBuffer);
}

async function upsertDelivery(context: HandleContext): Promise<DeliveryUpsertResult> {
  const existing = await prisma.githubDeliveryEvent.findUnique({
    where: {
      deliveryId: context.deliveryId
    }
  });

  if (existing) {
    return { alreadyProcessed: true };
  }

  await prisma.githubDeliveryEvent.create({
    data: {
      deliveryId: context.deliveryId,
      eventType: context.eventType
    }
  });

  return { alreadyProcessed: false };
}

async function onPushEvent(eventPayload: any): Promise<void> {
  const repositoryId = eventPayload?.repository?.id;
  if (typeof repositoryId !== 'number') {
    return;
  }

  const settings = await prisma.projectGithubSetting.findMany({
    where: {
      repoId: BigInt(repositoryId)
    }
  });

  if (settings.length === 0) {
    return;
  }

  const githubClient = createGithubClient();

  for (const setting of settings) {
    await importLocaleFilesFromPush(
      {
        githubClient,
        prismaClient: prisma
      },
      {
        projectId: setting.projectId,
        localePathPattern: setting.localePathPattern,
        repository: {
          owner: setting.repoOwner,
          name: setting.repoName
        },
        beforeSha: eventPayload.before,
        afterSha: eventPayload.after
      }
    );
  }
}

async function onInstallationEvent(): Promise<void> {
  return;
}

const defaultDeps: HandleGithubWebhookDeps = {
  verifySignature: verifyGithubSignature,
  upsertDelivery,
  onPushEvent,
  onInstallationEvent
};

export async function handleGithubWebhook(
  request: Request,
  deps: HandleGithubWebhookDeps = defaultDeps
): Promise<Response> {
  const signature = request.headers.get('x-hub-signature-256') || '';
  const deliveryId = request.headers.get('x-github-delivery') || '';
  const eventType = request.headers.get('x-github-event') || '';

  const payloadText = await request.text();

  const isValidSignature = await deps.verifySignature(payloadText, signature);
  if (!isValidSignature) {
    return Response.json({ ok: false, error: 'invalid_signature' }, { status: 401 });
  }

  const delivery = await deps.upsertDelivery({ deliveryId, eventType });
  if (delivery.alreadyProcessed) {
    return Response.json({ ok: true, duplicate: true });
  }

  let eventPayload: any = {};
  if (payloadText.trim().length > 0) {
    eventPayload = JSON.parse(payloadText);
  }

  if (eventType === 'push') {
    await deps.onPushEvent(eventPayload, { deliveryId, eventType });
    return Response.json({ ok: true, handled: true });
  }

  if (eventType === 'installation') {
    await deps.onInstallationEvent(eventPayload, { deliveryId, eventType });
    return Response.json({ ok: true, handled: true });
  }

  return Response.json({ ok: true, handled: false });
}

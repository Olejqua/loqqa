import { describe, expect, it, vi } from 'vitest';

import { handleTranslationReviewBatch } from '../../../../src/app/api/internal/translations/review/batch/route';

describe('handleTranslationReviewBatch', () => {
  it('returns 400 for invalid project id', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/batch', {
      method: 'POST',
      body: JSON.stringify({ projectId: '', translationIds: ['tr-1'], action: 'approve' })
    });

    const response = await handleTranslationReviewBatch(request, {
      resolveReviewerActorContext: vi.fn(),
      applyBatchAction: vi.fn(),
      createAuditEvent: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_project_id' });
  });

  it('returns 400 for invalid translation ids', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/batch', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'project-1', translationIds: [], action: 'approve' })
    });

    const response = await handleTranslationReviewBatch(request, {
      resolveReviewerActorContext: vi.fn(),
      applyBatchAction: vi.fn(),
      createAuditEvent: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_translation_ids' });
  });

  it('returns 400 for invalid action', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/batch', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'project-1', translationIds: ['tr-1'], action: 'noop' })
    });

    const response = await handleTranslationReviewBatch(request, {
      resolveReviewerActorContext: vi.fn(),
      applyBatchAction: vi.fn(),
      createAuditEvent: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_action' });
  });

  it('applies batch approve action with auth reviewer membership', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/batch', {
      method: 'POST',
      body: JSON.stringify({
        projectId: 'project-1',
        translationIds: ['tr-1', 'tr-2'],
        action: 'approve'
      })
    });

    const applyBatchAction = vi.fn(async () => 2);
    const createAuditEvent = vi.fn(async () => {});

    const response = await handleTranslationReviewBatch(request, {
      resolveReviewerActorContext: vi.fn(async () => ({
        reviewedByMembershipId: 'membership-1',
        actorUserId: 'user-1'
      })),
      applyBatchAction,
      createAuditEvent
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      action: 'approve',
      updatedCount: 2
    });
    expect(applyBatchAction).toHaveBeenCalledWith({
      translationIds: ['tr-1', 'tr-2'],
      action: 'approve',
      reviewedByMembershipId: 'membership-1'
    });
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        action: 'translation.batch_reviewed',
        targetType: 'translation_batch',
        actorUserId: 'user-1'
      })
    );
  });
});

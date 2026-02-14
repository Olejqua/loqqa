import { describe, expect, it, vi } from 'vitest';

import { handleTranslationReviewHistory } from '../../../../src/app/api/internal/translations/review/history/route';

describe('handleTranslationReviewHistory', () => {
  it('returns 400 for invalid translation id', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/history?translationId=');

    const response = await handleTranslationReviewHistory(request, {
      getHistory: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_translation_id' });
  });

  it('returns audit history items for translation', async () => {
    const request = new Request(
      'http://localhost/api/internal/translations/review/history?translationId=tr-1'
    );

    const response = await handleTranslationReviewHistory(request, {
      getHistory: vi.fn(async () => [
        {
          id: 'audit-1',
          action: 'translation.draft_updated',
          createdAt: new Date('2026-02-13T12:00:00.000Z'),
          payload: {
            previousValue: 'Bonjour',
            value: 'Salut'
          }
        }
      ])
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      items: [
        {
          id: 'audit-1',
          action: 'translation.draft_updated',
          createdAt: '2026-02-13T12:00:00.000Z',
          payload: {
            previousValue: 'Bonjour',
            value: 'Salut'
          }
        }
      ]
    });
  });
});

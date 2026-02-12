import { describe, expect, it } from 'vitest';

import { getGithubConfig } from '../../../../src/lib/github/config';

describe('getGithubConfig', () => {
  it('returns parsed github app config with normalized private key', () => {
    const previous = {
      appId: process.env.GITHUB_APP_ID,
      secret: process.env.GITHUB_WEBHOOK_SECRET,
      key: process.env.GITHUB_APP_PRIVATE_KEY
    };

    process.env.GITHUB_APP_ID = '12345';
    process.env.GITHUB_WEBHOOK_SECRET = 'whsec_123';
    process.env.GITHUB_APP_PRIVATE_KEY = 'line1\\nline2';

    const config = getGithubConfig();

    expect(config).toEqual({
      appId: 12345,
      webhookSecret: 'whsec_123',
      privateKey: 'line1\nline2'
    });

    process.env.GITHUB_APP_ID = previous.appId;
    process.env.GITHUB_WEBHOOK_SECRET = previous.secret;
    process.env.GITHUB_APP_PRIVATE_KEY = previous.key;
  });

  it('throws clear error when required env is missing', () => {
    const previous = process.env.GITHUB_WEBHOOK_SECRET;
    delete process.env.GITHUB_WEBHOOK_SECRET;

    expect(() => getGithubConfig()).toThrow(
      'Missing required environment variable: GITHUB_WEBHOOK_SECRET'
    );

    process.env.GITHUB_WEBHOOK_SECRET = previous;
  });
});

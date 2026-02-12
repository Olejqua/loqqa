export type GithubConfig = {
  appId: number;
  webhookSecret: string;
  privateKey: string;
};

function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (value === undefined || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export function getGithubConfig(): GithubConfig {
  const appIdRaw = getRequiredEnv('GITHUB_APP_ID');
  const webhookSecret = getRequiredEnv('GITHUB_WEBHOOK_SECRET');
  const privateKeyRaw = getRequiredEnv('GITHUB_APP_PRIVATE_KEY');

  const appId = Number.parseInt(appIdRaw, 10);
  if (Number.isNaN(appId)) {
    throw new Error('Invalid GITHUB_APP_ID: expected integer');
  }

  return {
    appId,
    webhookSecret,
    privateKey: privateKeyRaw.replace(/\\n/g, '\n')
  };
}

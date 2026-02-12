import { handleGithubWebhook } from '@/lib/github/webhook';

export async function POST(request: Request) {
  return handleGithubWebhook(request);
}

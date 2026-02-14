import { Suspense } from 'react';

import { AiBillingPanel } from '@/components/ai/ai-billing-panel';
import { GithubSettingsPanel } from '@/components/github/github-settings-panel';
import { TranslationReviewPanel } from '@/components/translations/translation-review-panel';

export default function AppHomePage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl px-4 py-12">Loading workspace...</main>}>
      <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-12 sm:py-14">
        <GithubSettingsPanel />
        <AiBillingPanel />
        <TranslationReviewPanel />
      </main>
    </Suspense>
  );
}

'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { SplitDaysEditor, SplitErrorAlert } from '@/modules/split/components/split-days-editor';
import { useSplitEditor } from '@/modules/split/components/use-split-editor';
import type { SplitEditorDto } from '@/modules/split/types';
import {
  OnboardingFrame,
  OnboardingHeading,
  OnboardingNote,
  OnboardingTop,
} from './onboarding-chrome';
import { saveStep, type SaveFailure } from './save-step';

/**
 * 0k Your split: the same editor as 4b/4c, on one page. Start training finishes onboarding and
 * opens Today. Offline or a failed save keeps every edit on screen with Try again.
 */
export function EditSplit({ initial }: { initial: SplitEditorDto }) {
  const router = useRouter();
  const editor = useSplitEditor(initial);
  const [finishing, setFinishing] = React.useState(false);
  const [failure, setFailure] = React.useState<SaveFailure | null>(null);
  const empty = editor.data.days.length === 0;

  async function finish() {
    if (finishing) return;
    setFinishing(true);
    setFailure(null);
    const res = await saveStep({ step: 'finish' });
    if (!res.ok) {
      setFailure({
        title: "Couldn't save your split",
        detail: res.failure.detail.startsWith('Check your connection')
          ? "You're offline. Your edits are still here; try again when you have signal."
          : res.failure.detail,
      });
      setFinishing(false);
      return;
    }
    router.replace('/today');
    router.refresh();
  }

  const saving = editor.status === 'saving';
  const retrying = Boolean(editor.error || failure);

  return (
    <OnboardingFrame wide>
      <OnboardingTop step={4} backHref="/onboarding/split" />
      <OnboardingHeading title="Your split">
        {empty
          ? 'Add the days you train, in the order you do them.'
          : 'Trackr shows the next day each time you open it. Skip the gym and it waits.'}
      </OnboardingHeading>

      <SplitDaysEditor editor={editor} mode="onboarding" />

      <div className="sticky bottom-0 z-[var(--z-sticky)] -mx-1 mt-auto grid gap-3 bg-background px-1 pt-6 pb-1 lg:pt-8">
        <div aria-live="polite" className="contents">
          {failure ? (
            <OnboardingNote tone="warning" title={failure.title}>
              {failure.detail}
            </OnboardingNote>
          ) : (
            <SplitErrorAlert editor={editor} />
          )}
        </div>
        {retrying ? (
          <Button
            pill
            block
            loading={saving || finishing}
            onClick={() => {
              if (failure) void finish();
              else editor.retry();
            }}
          >
            <RefreshCw aria-hidden="true" />
            Try again
          </Button>
        ) : (
          <Button pill block loading={finishing || saving} disabled={empty} onClick={finish}>
            {finishing ? 'Saving your split' : saving ? 'Saving' : 'Start training'}
          </Button>
        )}
      </div>
    </OnboardingFrame>
  );
}

'use client';

import { SubPage } from './sub-page';
import { SaveNote, SplitDaysEditor, SplitErrorAlert } from './split-days-editor';
import { useSplitEditor } from './use-split-editor';
import type { SplitEditorDto } from '@/modules/split/types';

/** 4b Split: the whole rotation. Each change saves on its own. */
export function SplitSettings({
  initial,
  nextUpId,
}: {
  initial: SplitEditorDto;
  nextUpId: string | null;
}) {
  const editor = useSplitEditor(initial);
  return (
    <SubPage title="Split" actions={<SaveNote status={editor.status} />}>
      <SplitErrorAlert editor={editor} className="mb-3" />
      <SplitDaysEditor
        editor={editor}
        mode="settings"
        nextUpId={nextUpId}
        dayHref={(id) => `/settings/split/${id}`}
      />
    </SubPage>
  );
}

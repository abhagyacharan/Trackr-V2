'use client';

import { SubPage } from './sub-page';
import { SaveNote, SplitDaysEditor, SplitErrorAlert } from './split-days-editor';
import { useSplitEditor } from './use-split-editor';
import type { SplitEditorDto } from '@/modules/split/types';
import { KeepPageOffline } from '@/modules/offline/keep-page-offline';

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
    <>
      <KeepPageOffline
        also={editor.data.days.filter((d) => !d.isRest).map((d) => `/settings/split/${d.id}`)}
      />
      <SubPage title="Split" actions={<SaveNote status={editor.status} />}>
        <SplitErrorAlert editor={editor} className="mb-3" />
        <SplitDaysEditor
          editor={editor}
          mode="settings"
          nextUpId={nextUpId}
          dayHref={(id) => `/settings/split/${id}`}
        />
      </SubPage>
    </>
  );
}

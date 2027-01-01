'use client';

import * as React from 'react';
import { notFound, usePathname } from 'next/navigation';
import { placeOf } from './running-address';
import { RunningView } from './running-view';
import { SummaryLoading, SummaryView } from './summary-view';

const TITLES = { now: 'Training · Trackr', summary: 'Activity summary · Trackr' } as const;

/**
 * What /activity/now and /activity/[workoutId] both render: training (3c) or a summary (3d),
 * chosen by the address in the browser. So Finish and Undo switch between them without the
 * server (running-address.ts), and the one saved page that answers every summary offline
 * (sw.ts) can only show the activity its address names.
 */
export function WorkoutScreen(props: { initialDate: string; timeZone: string }) {
  const place = placeOf(usePathname());
  const key = place === null ? null : place.kind === 'now' ? 'now' : place.id;

  const shown = React.useRef(key);
  React.useLayoutEffect(() => {
    if (shown.current === key || key === null) return;
    shown.current = key;
    // Switched in place: a new page to the user, so from its top and with its own title.
    window.scrollTo(0, 0);
    document.title = TITLES[key === 'now' ? 'now' : 'summary'];
  }, [key]);

  if (place === null) return <NoPlace />;
  return place.kind === 'now' ? (
    <RunningView {...props} />
  ) : (
    <SummaryView key={place.id} id={place.id} {...props} />
  );
}

/**
 * The saved page rendered for no activity (on the server, and until the phone reads its address):
 * the summary's loading shape. Opened at its own address it is a page that does not exist.
 */
function NoPlace() {
  const [lost, setLost] = React.useState(false);
  React.useEffect(() => {
    const t = window.setTimeout(() => setLost(true));
    return () => window.clearTimeout(t);
  }, []);
  if (lost) notFound();
  return <SummaryLoading />;
}

// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useOpenAfterMount } from './use-open-after-mount';

afterEach(() => cleanup());

/** A sheet that is remounted per opening (like today-view): records `open` on every render. */
function Sheet({ opens, wanted, log }: { opens: number; wanted: boolean; log: boolean[][] }) {
  return <Inner key={opens} opens={opens} wanted={wanted} log={log} />;
}
function Inner({ opens, wanted, log }: { opens: number; wanted: boolean; log: boolean[][] }) {
  const open = useOpenAfterMount(opens, wanted);
  log[opens] ??= [];
  log[opens]!.push(open);
  return <input />;
}

describe('useOpenAfterMount', () => {
  it('renders closed first, then open, for every opening', async () => {
    const log: boolean[][] = [];
    const { rerender } = render(<Sheet opens={0} wanted={false} log={log} />);
    act(() => rerender(<Sheet opens={1} wanted log={log} />));
    expect(log[1]![0]).toBe(false);
    await waitFor(() => expect(log[1]!.at(-1)).toBe(true));
    // closes at once
    act(() => rerender(<Sheet opens={1} wanted={false} log={log} />));
    expect(log[1]!.at(-1)).toBe(false);
    // the second opening is a fresh mount, closed first again
    act(() => rerender(<Sheet opens={2} wanted log={log} />));
    expect(log[2]![0]).toBe(false);
    await waitFor(() => expect(log[2]!.at(-1)).toBe(true));
  });
});

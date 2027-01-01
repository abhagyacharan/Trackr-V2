/** Where on the screen a text starts to read in, and where it is done (share of the view height). */
const FROM = 0.94;
const TO = 0.58;
/** The fastest a text may read in, in seconds: a jump to a section still reads, not pops. */
const TAKES = 0.85;
/** Once scrolling stops, a text on screen finishes by itself instead of staying half read. */
const IDLE_MS = 160;

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How far a text at `top` px should have been read, 0..1. Pure. */
export const readTo = (top: number, view: number) => clamp((FROM - top / view) / (FROM - TO));

/**
 * Reads every `[data-read]` text in as it scrolls up the screen (read.tsx). Once read it stays. What
 * is on screen when the page opens is not hidden first. Returns the clean-up.
 */
export function startReveal(root: HTMLElement): () => void {
  const waiting = new Map<HTMLElement, number>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-read]')) {
    if (el.getBoundingClientRect().top < window.innerHeight) continue;
    el.style.setProperty('--p', '0');
    waiting.set(el, 0);
  }
  root.classList.add('reads');
  let raf = 0,
    prev = 0,
    moved = 0;
  const step = (ts: number) => {
    raf = 0;
    const dt = Math.min(0.05, (ts - (prev || ts)) / 1000);
    prev = ts;
    const view = window.innerHeight;
    const idle = ts - moved > IDLE_MS;
    let busy = !idle;
    for (const [el, p] of waiting) {
      const top = el.getBoundingClientRect().top;
      if (top > view) continue;
      const goal = idle || top < 0 ? 1 : readTo(top, view);
      const next = Math.min(Math.max(goal, p), p + dt / TAKES);
      if (next >= 1) {
        waiting.delete(el);
        el.style.removeProperty('--p');
        continue;
      }
      if (next !== p) {
        waiting.set(el, next);
        el.style.setProperty('--p', next.toFixed(3));
      }
      if (next < goal) busy = true;
    }
    if (busy && waiting.size) raf = requestAnimationFrame(step);
    else prev = 0;
  };
  const wake = () => {
    moved = performance.now();
    raf ||= requestAnimationFrame(step);
  };
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', wake);
  return () => {
    window.removeEventListener('scroll', wake);
    window.removeEventListener('resize', wake);
    cancelAnimationFrame(raf);
    root.classList.remove('reads');
    for (const el of waiting.keys()) el.style.removeProperty('--p');
  };
}

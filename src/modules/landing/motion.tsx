'use client';

import * as React from 'react';
import { stageBus } from './bus';
import * as sound from './stage/sound';
import type { Stage } from './stage/stage';
import { coveringPlate, seatedCount, type PageLayout, type Span } from './stage/timeline';
import { loadedKg } from './story';

const FIELDS = ['red', 'blue', 'yellow', 'green'] as const;
/** A jump longer than this many screens cuts instead of gliding past every section. */
const LONG_JUMP = 2.2;

/**
 * Runs 0a Home: loads the 3D stage, measures the page for it, feeds it the scroll and the pointer,
 * and mirrors what it shows in the page (the kilos, the nav's colour, the white copy of the number
 * under the rolling plate). Without it, or with reduced motion, the page stands as drawn.
 */
export function LandingMotion() {
  React.useEffect(() => {
    const root = document.querySelector<HTMLElement>('.lp');
    if (!root) return;
    const html = document.documentElement;
    const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
    const $$ = <T extends Element = HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)];
    const cleanups: (() => void)[] = [];
    const on = <K extends keyof WindowEventMap>(
      type: K,
      fn: (e: WindowEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      window.addEventListener(type, fn, opts);
      cleanups.push(() => window.removeEventListener(type, fn, opts));
    };
    let gone = false;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gl = new URLSearchParams(window.location.search).get('gl');
    // a phone on its side has no room for the words and the bar at once
    const tall = window.matchMedia('(min-height: 480px)');
    const wanted = !reduce && tall.matches && 'WebGL2RenderingContext' in window && gl !== '0';
    // a client navigation runs no inline script
    if (wanted) html.dataset.stage ??= 'wait';

    /* the section in view lights its link; the button waits until the hero's own is gone */
    const nav = $('.nav');
    const links = $$<HTMLAnchorElement>('.nav .links a');
    const hero = $('.hero');
    const spy = () => {
      const mid = window.innerHeight * 0.5;
      for (const a of links) {
        const r = $(a.getAttribute('href')!).getBoundingClientRect();
        if (r.top <= mid && r.bottom > mid) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
      nav.classList.toggle('past', hero.getBoundingClientRect().bottom < window.innerHeight * 0.4);
      if (html.dataset.stage) return;
      // the still page: the section under the bar decides its colour
      const f = FIELDS.find((c) => {
        const r = $(`.field.${c}`).getBoundingClientRect();
        return r.top <= 36 && r.bottom > 36;
      });
      nav.dataset.on = f ?? '';
      nav.classList.toggle('cover', window.scrollY > hero.offsetHeight * 0.5);
    };
    on('scroll', spy, { passive: true });
    on('resize', spy);
    spy();

    /* lines draw themselves once, when they come into view */
    if (!reduce) {
      const io = new IntersectionObserver(
        (es) =>
          es.forEach((e) => {
            if (!e.isIntersecting) return;
            e.target.classList.add('drawn');
            io.unobserve(e.target);
          }),
        { threshold: 0.3 },
      );
      $$('[data-draw]').forEach((el) => {
        el.classList.add('draws');
        io.observe(el);
      });
      cleanups.push(() => io.disconnect());
    }

    if (!wanted) return () => cleanups.forEach((f) => f());

    /* ---------- the stage ---------- */
    let stage: Stage | null = null;
    let raf = 0;
    const still = () => {
      delete html.dataset.stage;
      cancelAnimationFrame(raf);
      stageBus.connect(null);
      stage?.dispose();
      stage = null;
      spy();
    };

    const start = async () => {
      const { createStage } = await import('./stage/stage');
      if (gone) return;
      const canvas = $<HTMLCanvasElement>('.stage');
      stage = createStage(
        canvas,
        {
          onSeat: (i, seated) => {
            if (seated) sound.plate(i, 0.9);
          },
          onKnock: (p) => sound.knock(p),
          onLift: (e) => stageBus.emit(e),
        },
        gl === '1',
      );
      tall.addEventListener('change', still, { once: true });
      cleanups.push(() => tall.removeEventListener('change', still));
      canvas.addEventListener('webglcontextlost', still);
      cleanups.push(() => canvas.removeEventListener('webglcontextlost', still));

      const span = (el: Element): Span => {
        const r = el.getBoundingClientRect();
        return { top: r.top + window.scrollY, height: r.height };
      };
      let layout: PageLayout;
      const measure = () => {
        const word = $('.word').getBoundingClientRect();
        layout = {
          view: canvas.clientHeight,
          hero: hero.offsetHeight,
          words:
            Math.max(
              ...[$('.hero h1'), $('.hero .say')].map((el) => el.getBoundingClientRect().bottom),
            ) + window.scrollY,
          climb: span($('.climb')),
          runways: $$('.runway').map(span),
          lift: span($('.lift')),
          floor: word.top + window.scrollY - word.height * 0.016,
        };
        stage?.layout(layout);
      };
      html.dataset.stage = 'on';
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(root);
      ro.observe(canvas);
      cleanups.push(() => ro.disconnect());
      void document.fonts?.ready.then(() => !gone && measure());
      const theme = new MutationObserver(() => stage?.recolour());
      theme.observe(html, { attributes: true, attributeFilter: ['data-theme'] });
      cleanups.push(() => theme.disconnect());
      stageBus.connect((h) => stage?.hold(h));

      /* the pointer: the bar leans to it; the plates on the floor can be rolled */
      let dragging = false;
      const overControl = (e: PointerEvent) =>
        (e.target as Element).closest('a, button, input, label') !== null;
      on('pointermove', (e) => {
        if (!stage) return;
        if (dragging) return stage.drag(e.clientX);
        if (e.pointerType !== 'mouse') return;
        stage.point(
          (e.clientX / window.innerWidth) * 2 - 1,
          (e.clientY / window.innerHeight) * 2 - 1,
        );
        root.classList.toggle('can-roll', !overControl(e) && stage.pick(e.clientX, e.clientY) >= 0);
      });
      on('pointerdown', (e) => {
        if (!stage || e.button || overControl(e)) return;
        const i = stage.pick(e.clientX, e.clientY);
        if (i < 0) return;
        dragging = true;
        root.classList.add('rolling');
        stage.grab(i, e.clientX);
        if (e.pointerType === 'mouse') e.preventDefault(); // no text selection while rolling
      });
      const letGo = () => {
        if (!dragging) return;
        dragging = false;
        root.classList.remove('rolling');
        stage?.drop();
      };
      on('pointerup', letGo);
      on('pointercancel', letGo);

      /* what the page mirrors */
      const nums = [0, 1, 2].map((i) => $$(`[data-num="${i}"]`));
      const copy = $('.on-plate');
      const load = $('[data-load]');
      const kgs = $$('[data-kg]');
      let step = -1,
        shownKg = loadedKg(0),
        wrote = '',
        covered = -2;
      const write = (y: number, dt: number) => {
        // the three sets: each new number drops in and knocks the last one out
        const through = (y - layout.climb.top) / layout.view;
        const s = through < 0.32 ? 0 : through < 0.72 ? 1 : 2;
        if (s !== step) {
          step = s;
          nums.forEach((els, i) =>
            els.forEach((el) => {
              el.dataset.at = i < s ? 'beaten' : i > s ? 'next' : 'now';
            }),
          );
        }
        const goal = loadedKg(seatedCount(y, layout));
        if (Math.abs(goal - shownKg) > 0.4) shownKg += (goal - shownKg) * (1 - Math.exp(-dt * 11));
        else shownKg = goal;
        const text = String(Math.round(shownKg));
        if (wrote !== text) {
          wrote = text;
          load.textContent = text;
          kgs.forEach((k, i) => {
            const lo = loadedKg(i),
              hi = loadedKg(i + 1);
            k.textContent = String(Math.round(Math.min(hi, Math.max(lo, shownKg))));
          });
          // the type gains weight with the bar
          root.style.setProperty('--heft', String(Math.round(500 + ((shownKg - 20) / 140) * 400)));
        }
        const c = coveringPlate(y, layout);
        const edge = stage?.edge;
        // the nav turns with whatever is behind it
        let behind = c;
        if (edge) {
          const inside = Math.hypot(edge.x - window.innerWidth / 2, edge.y - 36) < edge.r;
          const coming = [0, 1, 2, 3].find((i) => y < (layout.runways[i]?.top ?? 0));
          if (inside && coming !== undefined) behind = coming;
        }
        nav.classList.toggle(
          'cover',
          c >= 0 || y > layout.runways[3]!.top + layout.runways[3]!.height - layout.view * 0.5,
        );
        if (behind !== covered) {
          covered = behind;
          nav.dataset.on = behind < 0 ? '' : FIELDS[behind]!;
        }
        copy.style.clipPath = edge
          ? `circle(${edge.r}px at ${edge.x}px ${edge.y}px)`
          : c === 0
            ? 'none'
            : 'circle(0)';
      };

      let y = window.scrollY,
        prev = 0;
      const loop = (ts: number) => {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.064, (ts - (prev || ts)) / 1000);
        prev = ts;
        const raw = window.scrollY;
        if (Math.abs(raw - y) > layout.view * LONG_JUMP) y = raw;
        else y += (raw - y) * (1 - Math.exp(-dt * 13));
        if (Math.abs(raw - y) < 0.3) y = raw;
        write(y, dt);
        stage?.frame(y, raw, dt);
      };
      raf = requestAnimationFrame(loop);
    };
    start().catch((err: unknown) => {
      console.warn('Trackr: the 3D stage could not start, showing the still page.', err);
      if (!gone) still();
    });

    /* links within the page glide when near and cut when far */
    const jump = (e: MouseEvent) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const to = a.hash === '#top' ? root : root.querySelector(a.hash);
      if (!to) return;
      const far = Math.abs(to.getBoundingClientRect().top) > window.innerHeight * LONG_JUMP;
      html.style.scrollBehavior = far ? 'auto' : 'smooth';
      window.setTimeout(() => {
        html.style.scrollBehavior = '';
      }, 60);
    };
    root.addEventListener('click', jump);
    cleanups.push(() => root.removeEventListener('click', jump));

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      stageBus.connect(null);
      stage?.dispose();
      delete html.dataset.stage;
      cleanups.forEach((f) => f());
    };
  }, []);
  return null;
}

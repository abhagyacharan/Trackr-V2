'use client';

import * as React from 'react';
import { createIron } from './iron';
import { startReveal } from './reveal';
import { clockMarkup } from './seg7';
import * as sound from './stage/sound';
import type { Stage } from './stage/stage';
import {
  clamp01,
  coveredAt,
  coveringPlate,
  seatedCount,
  type PageLayout,
  type Span,
} from './stage/timeline';
import { loadedKg } from './story';

const FIELDS = ['yellow', 'red', 'blue', 'green'] as const;
/** The plate that rolls in over the number you beat. */
const RED = 1;

type On = <K extends keyof WindowEventMap>(
  type: K,
  fn: (e: WindowEventMap[K]) => void,
  opts?: AddEventListenerOptions,
) => void;

/** The footer: the gym clock, the halftone bar that loads as it comes up, and the page lifting off it. */
function startFooter(root: HTMLElement, reduce: boolean, on: On): () => void {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const clock = $<SVGSVGElement>('#gclock');
  const tick = () => {
    const d = new Date();
    const two = (n: number) => String(n).padStart(2, '0');
    clock.innerHTML = clockMarkup(
      two(d.getHours()),
      two(d.getMinutes()),
      reduce || d.getSeconds() % 2 === 0,
    );
  };
  tick();
  const ticking = reduce ? 0 : window.setInterval(tick, 1000);

  const floor = $('.floor'),
    giant = $('.giant');
  const bar = createIron($<HTMLCanvasElement>('#floorbar'), {
    plates: 3,
    fill: 0.75,
    noGL: new URLSearchParams(window.location.search).get('gl') === '0',
    frame: (W, H) => ({
      cx: W / 2,
      cy: H * 0.5,
      scale: Math.min(H * 0.46, (W * 0.4) / 2.4),
      yaw: -0.12,
      pitch: 0.12,
    }),
  });
  const fit = () => {
    root.classList.toggle(
      'reveal-foot',
      // desktop only: on a phone the address bar would switch it on and off mid-scroll
      !reduce && window.innerWidth >= 1024 && floor.offsetHeight < window.innerHeight - 40,
    );
    bar.size();
    bar.draw();
  };
  fit();
  on('resize', fit);

  let raf = 0;
  const main = $('main');
  const io = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);
    if (!e?.isIntersecting) return;
    bar.size();
    if (reduce) {
      bar.p = 1;
      bar.draw();
      return;
    }
    const fast = bar.mode === 'webgl';
    let shown = 0,
      prev = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(64, ts - (prev || ts));
      prev = ts;
      // stuck to the bottom, the footer never moves: what uncovers it is the end of the page
      const open = window.innerHeight - main.getBoundingClientRect().bottom;
      const g = giant.getBoundingClientRect();
      const before = g.top - floor.getBoundingClientRect().top;
      const goal = clamp01((open - before) / g.height);
      if (open <= 0 && shown < 0.001) return;
      const was = shown;
      shown += (goal - shown) * (1 - Math.exp(-dt / 140));
      bar.p = shown;
      bar.sway = Math.sin(ts / 3200) * 0.03;
      if (fast || Math.abs(shown - was) > 0.002) bar.draw();
    };
    raf = requestAnimationFrame(loop);
  });
  io.observe(giant);
  return () => {
    window.clearInterval(ticking);
    cancelAnimationFrame(raf);
    io.disconnect();
    bar.dispose();
  };
}

/**
 * WebGL drawn by the processor takes seconds a frame here. Browsers should refuse it when asked
 * (`failIfMajorPerformanceCaveat`), but Chrome's SwiftShader no longer does, so its name is read too.
 */
function hasGraphicsCard(): boolean {
  const gl = document
    .createElement('canvas')
    .getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|basic render/i.test(name);
}

/**
 * Runs 0a Home: loads the 3D stage, measures the page for it, feeds it the scroll, and mirrors what
 * it shows in the page (the kilos, the nav's colour, the white copy of the number under the rolling
 * plate); reads the texts in; runs the footer. Without it, or with reduced motion, the page stands
 * as drawn.
 */
export function LandingMotion() {
  React.useEffect(() => {
    const root = document.querySelector<HTMLElement>('.lp');
    if (!root) return;
    const html = document.documentElement;
    const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
    const $$ = <T extends Element = HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)];
    const cleanups: (() => void)[] = [];
    const on: On = (type, fn, opts) => {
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
    const first = $('#log');
    const spy = () => {
      const mid = window.innerHeight * 0.5;
      for (const a of links) {
        const r = $(a.getAttribute('href')!).getBoundingClientRect();
        if (r.top <= mid && r.bottom > mid) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
      nav.classList.toggle('past', first.getBoundingClientRect().top < window.innerHeight * 0.7);
      if (html.dataset.stage) return;
      // the still page: the section under the bar decides its colour
      const f = FIELDS.find((c) => {
        const r = $(`.field.${c}`).getBoundingClientRect();
        return r.top <= 36 && r.bottom > 36;
      });
      nav.dataset.on = f ?? '';
      nav.classList.toggle('cover', window.scrollY > 80);
    };
    on('scroll', spy, { passive: true });
    on('resize', spy);
    spy();

    cleanups.push(startFooter(root, reduce, on));

    if (!reduce) {
      cleanups.push(startReveal(root));
      /* lines draw themselves once, when they come into view */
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
      stage?.dispose();
      stage = null;
      spy();
    };

    const start = async () => {
      if (gl !== '1' && !hasGraphicsCard()) return still();
      const { createStage } = await import('./stage/stage');
      if (gone) return;
      const canvas = $<HTMLCanvasElement>('.stage');
      stage = createStage(
        canvas,
        {
          onSeat: (i, seated) => {
            if (seated) sound.plate(i, 0.9);
          },
        },
        gl === '1',
      );
      await stage.ready;
      if (gone) return;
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
        const runways = $$('.runway').map(span);
        const climb = span($('.climb'));
        layout = {
          view: canvas.clientHeight,
          enters: [span(hero), climb, runways[1]!, runways[2]!],
          runways,
        };
        climbTop = climb.top;
        stage?.layout(layout);
      };
      let climbTop = 0;
      html.dataset.stage = 'on';
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe($('main'));
      ro.observe(canvas);
      cleanups.push(() => ro.disconnect());
      void document.fonts?.ready.then(() => !gone && measure());
      const theme = new MutationObserver(() => stage?.recolour());
      theme.observe(html, { attributes: true, attributeFilter: ['data-theme'] });
      cleanups.push(() => theme.disconnect());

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
        const through = (y - climbTop) / layout.view;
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
        const edge = stage?.edge ?? null;
        const coming = edge ? FIELDS.findIndex((_, i) => y < coveredAt(i, layout)) : -1;
        // the nav turns with whatever is behind it
        const inside =
          edge !== null && Math.hypot(edge.x - window.innerWidth / 2, edge.y - 36) < edge.r;
        const behind = inside ? coming : c;
        const last = layout.runways[3]!;
        nav.classList.toggle('cover', c >= 0 || y > last.top + last.height - layout.view * 0.5);
        if (behind !== covered) {
          covered = behind;
          nav.dataset.on = behind < 0 ? '' : FIELDS[behind]!;
        }
        copy.style.clipPath =
          edge && coming === RED
            ? `circle(${edge.r}px at ${edge.x}px ${edge.y}px)`
            : c === RED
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
        // a jump cuts; a scroll is eased
        if (cut || Math.abs(raw - y) > layout.view * 1.5) y = raw;
        else y += (raw - y) * (1 - Math.exp(-dt * 13));
        cut = false;
        if (Math.abs(raw - y) < 0.3) y = raw;
        write(y, dt);
        stage?.frame(y, dt);
      };
      raf = requestAnimationFrame(loop);
    };
    /* the nav's links cut to their section, and the stage with them */
    let cut = false;
    on('hashchange', () => {
      cut = true;
    });
    start().catch((err: unknown) => {
      console.warn('Trackr: the 3D stage could not start, showing the still page.', err);
      if (!gone) still();
    });

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      stage?.dispose();
      delete html.dataset.stage;
      cleanups.forEach((f) => f());
    };
  }, []);
  return null;
}

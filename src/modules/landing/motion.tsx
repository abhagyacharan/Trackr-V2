'use client';

import * as React from 'react';
import { createIron } from './iron';
import { startReveal } from './reveal';
import type { Stage } from './stage/stage';
import { clamp01, coveringPlate, seatedCount, type PageLayout, type Span } from './stage/timeline';
import { loadedKg } from './story';
import { WIDE } from './wide';

const FIELDS = ['yellow', 'red', 'blue', 'green'] as const;
/** The plate that rolls in over the number you beat. */
const RED = 1;

type On = <K extends keyof WindowEventMap>(
  type: K,
  fn: (e: WindowEventMap[K]) => void,
  opts?: AddEventListenerOptions,
) => void;

/** The footer: the halftone bar that loads as it comes up, and the page lifting off it. */
function startFooter(root: HTMLElement, reduce: boolean, on: On): () => void {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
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

/** How long each set stands before the next one, and the last before the page turns red. */
const SET_MS = 1150;

/**
 * The three sets without the stage: they play by themselves when they come into view, one number
 * knocking the last one out, and the PR turns the page red, which the red section then carries on.
 * Scrolled away and back, they play again. `turned`: the nav's colour may have changed.
 */
function startClimb(root: HTMLElement, turned: () => void): () => void {
  const climb = root.querySelector<HTMLElement>('.climb')!;
  const at = (s: number) =>
    climb.querySelectorAll<HTMLElement>('[data-num]').forEach((el) => {
      const i = Number(el.dataset.num);
      el.dataset.at = i < s ? 'beaten' : i > s ? 'next' : 'now';
    });
  let timer = 0;
  let playing = false;
  const reset = () => {
    window.clearTimeout(timer);
    playing = false;
    delete climb.dataset.pr;
    at(0);
  };
  const play = (s: number) => {
    at(s);
    timer = window.setTimeout(
      () => {
        if (s < 2) return play(s + 1);
        climb.dataset.pr = '';
        turned();
      },
      s < 2 ? SET_MS : 420,
    );
  };
  climb.dataset.plays = '';
  reset();
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e!.isIntersecting) reset();
      else if (e!.intersectionRatio >= 0.55 && !playing) {
        playing = true;
        play(0);
      }
    },
    { threshold: [0, 0.55] },
  );
  io.observe(climb);
  return () => {
    io.disconnect();
    reset();
    delete climb.dataset.plays;
    climb.querySelectorAll<HTMLElement>('[data-num]').forEach((el) => delete el.dataset.at);
  };
}

const onWide = (fn: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener('change', fn);
  return () => mq.removeEventListener('change', fn);
};

/**
 * Runs 0a Home: loads the 3D stage, measures the page for it, feeds it the scroll, and mirrors what
 * it shows in the page (the kilos, the nav's colour, the white copy of the number under the rolling
 * plate); reads the texts in; runs the footer. Without it, or with reduced motion, the page stands
 * as drawn.
 */
export function LandingMotion() {
  // a tablet turned, a phone unfolded, a window resized: the page starts again as the other kind
  const wide = React.useSyncExternalStore(
    onWide,
    () => window.matchMedia(WIDE).matches,
    () => null,
  );
  React.useEffect(() => {
    if (wide === null) return;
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
    const wanted = !reduce && wide && 'WebGL2RenderingContext' in window && gl !== '0';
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
      const red = 'pr' in $('.climb').dataset;
      // the still page: the section under the bar decides its colour
      const f = FIELDS.find((c) => {
        const r = $(c === 'red' && red ? '#prs' : `.field.${c}`).getBoundingClientRect();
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

    const byItself = () => {
      if (!reduce) cleanups.push(startClimb(root, spy));
    };
    if (!wanted) {
      byItself();
      return () => cleanups.forEach((f) => f());
    }

    /* ---------- the stage ---------- */
    let stage: Stage | null = null;
    let raf = 0;
    const still = () => {
      delete html.dataset.stage;
      cancelAnimationFrame(raf);
      stage?.dispose();
      stage = null;
      spy();
      byItself();
    };

    const start = async () => {
      if (gl !== '1' && !hasGraphicsCard()) return still();
      const { createStage } = await import('./stage/stage');
      if (gone) return;
      let canvas = $<HTMLCanvasElement>('.stage');
      if ('used' in canvas.dataset) {
        // a canvas that gave its context back never gets another
        const fresh = canvas.cloneNode() as HTMLCanvasElement;
        canvas.replaceWith(fresh);
        canvas = fresh;
      }
      canvas.dataset.used = '';
      stage = createStage(canvas, gl === '1');
      await stage.ready;
      if (gone) return;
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
        // the nav turns with whatever is behind it
        const inside =
          edge !== null && Math.hypot(edge.x - window.innerWidth / 2, edge.y - 36) < edge.r;
        const behind = inside ? edge.i : c;
        const last = layout.runways[3]!;
        nav.classList.toggle('cover', c >= 0 || y > last.top + last.height - layout.view * 0.5);
        if (behind !== covered) {
          covered = behind;
          nav.dataset.on = behind < 0 ? '' : FIELDS[behind]!;
        }
        copy.style.clipPath =
          edge?.i === RED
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
  }, [wide]);
  return null;
}

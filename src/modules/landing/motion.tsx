'use client';

import * as React from 'react';
import { createIron, type Iron } from './iron';
import { clockMarkup, liftMarkup } from './seg7';
import { CLOCK_STEPS, PLATE_VARS, platesOn, tallyCopy } from './story';

/**
 * Everything that moves on 0a Home, as in the approved prototype (docs/design/screens/0a-home.html):
 * the hero barbell loading plates with scroll (eased toward the scroll target every frame), the
 * tally, the nav turning solid and lighting the section in view, the PR clock, the pinned phone in
 * How it works and its beam, arrivals, the hypnogram drawing, the footer's gym clock and its bar.
 * The page is complete without it: with reduced motion everything is drawn in its end state.
 */
export function LandingMotion() {
  React.useEffect(() => {
    const root = document.querySelector<HTMLElement>('.lp');
    if (!root) return;
    const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s);
    const $$ = <T extends Element = HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const noGL = new URLSearchParams(window.location.search).get('gl') === '0';
    const cleanups: (() => void)[] = [];
    const on = <K extends keyof WindowEventMap>(
      type: K,
      fn: (e: WindowEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      window.addEventListener(type, fn, opts);
      cleanups.push(() => window.removeEventListener(type, fn));
    };
    const observe = (io: IntersectionObserver, els: Element[]) => {
      els.forEach((el) => io.observe(el));
      cleanups.push(() => io.disconnect());
    };

    /* ---------- 1 · the hero barbell ---------- */
    const section = $('.iron')!;
    const pin = $('.iron .pin')!;
    const heroCanvas = $<HTMLCanvasElement>('#iron')!;
    const iron: Iron = createIron(heroCanvas, {
      plates: 3,
      fill: 0.75,
      cell: window.innerWidth >= 1024 ? 8 : 6,
      noGL,
      frame: (W) => {
        const pr = pin.getBoundingClientRect();
        const h1 = pin.querySelector('h1')!.getBoundingClientRect();
        const low = pin.querySelector('.low')!.getBoundingClientRect();
        if (W >= 1024) {
          // inside the page column, to the right of the words themselves
          const over = pin.querySelector('.over')!;
          const wr = over.getBoundingClientRect(),
            cs = getComputedStyle(over);
          const left = wr.left + parseFloat(cs.paddingLeft),
            right = wr.right - parseFloat(cs.paddingRight);
          const textRight = Math.max(
            ...[...pin.querySelectorAll('h1 > span')].map((e) => {
              const rg = document.createRange();
              rg.selectNodeContents(e);
              return rg.getBoundingClientRect().right;
            }),
          );
          const x0 = Math.max(textRight + 32, left + (right - left) * 0.42),
            room = Math.max(160, right - x0);
          return {
            cx: x0 + room * 0.5,
            cy: h1.top + h1.height / 2 - pr.top,
            scale: Math.min(h1.height * 0.6, room * 0.25),
            yaw: -1.02,
            pitch: 0.3,
          };
        }
        const top = h1.bottom - pr.top + 12,
          bot = low.top - pr.top - 12,
          band = Math.max(24, bot - top); // a note or a short screen makes the bar smaller, never over the words
        return {
          // three-quarter view, so it reads as a barbell across the screen and not as two discs
          cx: W / 2,
          cy: top + band / 2,
          scale: Math.min(band * 0.45, W * 0.235),
          yaw: -0.66,
          pitch: 0.24,
        };
      },
    });
    root.dataset.iron = iron.mode;
    // the frame is measured from the headline: measure again once the display font has loaded
    // and whenever the pinned hero changes size
    const remeasure = () => {
      iron.size();
      iron.draw();
    };
    void document.fonts?.ready.then(remeasure);
    const ro = new ResizeObserver(remeasure);
    ro.observe(pin.querySelector('h1')!);
    ro.observe(pin.querySelector('.low')!);
    cleanups.push(() => ro.disconnect());
    cleanups.push(() => iron.dispose());

    const wk = $('#wk')!,
      why = $('#why')!,
      days = $$('#days i');
    let lastN = -1;
    const tally = (p: number) => {
      const n = platesOn(p);
      if (n === lastN) return;
      lastN = n;
      const c = tallyCopy(n);
      wk.textContent = c.week;
      why.textContent = c.why;
      days.forEach((d, i) => d.classList.toggle('on', i < n));
    };
    days.forEach((d, i) => d.style.setProperty('--c', `var(${PLATE_VARS[i]})`));

    let target = 0,
      shown = 0;
    const onScroll = () => {
      const r = section.getBoundingClientRect(),
        // the pin's height, not innerHeight: that one jumps as a phone's address bar hides
        total = section.offsetHeight - pin.offsetHeight;
      target = Math.max(0, Math.min(1, -r.top / Math.max(1, total)));
    };
    on('resize', () => {
      iron.size();
      iron.draw();
    });

    /* nav: solid after the hero; the section that holds the middle of the screen lights its link */
    const nav = $('.nav')!;
    const links = $$<HTMLAnchorElement>('.nav .links a');
    const spy = () => {
      const mid = window.innerHeight * 0.45;
      let cur: HTMLAnchorElement | null = null;
      links.forEach((a) => {
        const el = document.querySelector(a.getAttribute('href')!.replace(/^\//, ''));
        if (!el) return;
        const rr = el.getBoundingClientRect();
        if (rr.top <= mid && rr.bottom > mid) cur = a;
      });
      links.forEach((a) =>
        a === cur ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'),
      );
      nav.classList.toggle('solid', window.scrollY > section.offsetHeight - pin.offsetHeight - 10);
    };
    on('scroll', spy, { passive: true });
    spy();

    /* ---------- 2 · the PR clock ---------- */
    const seg = $<SVGSVGElement>('#seg')!,
      subs = $$('.housing .sub span'),
      lamp = $('#lamp')!;
    const setStep = (i: number) => {
      seg.innerHTML = liftMarkup(...CLOCK_STEPS[i]);
      subs.forEach((s, k) => s.classList.toggle('now', k === i));
      lamp.classList.toggle('on', i === CLOCK_STEPS.length - 1);
    };

    /* ---------- 3 · how it works: the pinned phone shows the step in view ---------- */
    const screens = $$('.stage .screen'),
      steps = $$('.step');
    $('.book')!.classList.add('js-steps');
    observe(
      new IntersectionObserver(
        (es) =>
          es.forEach((e) => {
            if (!e.isIntersecting) return;
            const k = steps.indexOf(e.target as HTMLElement);
            steps.forEach((s, j) => s.classList.toggle('cur', j === k));
            screens.forEach((s, j) => s.classList.toggle('on', j === k));
          }),
        { rootMargin: '-45% 0px -45% 0px' },
      ),
      steps,
    );
    const grid = $('.book .grid')!;
    let beam = 0;

    /* ---------- footer: the gym clock, the bar on the floor, the reveal ---------- */
    const gclock = $<SVGSVGElement>('#gclock')!;
    const tick = () => {
      const d = new Date();
      const hh = String(d.getHours()).padStart(2, '0'),
        mm = String(d.getMinutes()).padStart(2, '0');
      gclock.innerHTML = clockMarkup(hh, mm, reduce || d.getSeconds() % 2 === 0);
    };
    tick();
    if (!reduce) {
      const id = window.setInterval(tick, 1000);
      cleanups.push(() => window.clearInterval(id));
    }
    const giant = $('.giant')!,
      floor = $('.floor')!;
    const floorBar = createIron($<HTMLCanvasElement>('#floorbar')!, {
      plates: 3,
      fill: 0.75,
      noGL,
      frame: (W, H) => ({
        cx: W / 2,
        cy: H * 0.5,
        scale: Math.min(H * 0.46, (W * 0.4) / 2.4),
        yaw: -0.12,
        pitch: 0.12,
      }),
    });
    cleanups.push(() => floorBar.dispose());
    const fitReveal = () =>
      root.classList.toggle(
        'reveal-foot',
        // desktop only: on a phone the address bar would switch it on and off mid-scroll
        !reduce && window.innerWidth >= 1024 && floor.offsetHeight < window.innerHeight - 40,
      );
    fitReveal();
    on('resize', () => {
      fitReveal();
      floorBar.size();
      floorBar.draw();
    });

    if (reduce) {
      iron.p = 1;
      iron.draw();
      tally(1);
      setStep(CLOCK_STEPS.length - 1);
      grid.style.setProperty('--beam', '1');
      floorBar.p = 1;
      const fio = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        floorBar.size();
        floorBar.draw();
        fio.disconnect();
      });
      observe(fio, [giant]);
      return () => cleanups.forEach((f) => f());
    }

    // arrivals
    root.classList.add('js-motion');
    const raf0 = requestAnimationFrame(() =>
      requestAnimationFrame(() => root.classList.add('loaded')),
    );
    cleanups.push(() => cancelAnimationFrame(raf0));
    const rio = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          rio.unobserve(e.target);
        }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    observe(rio, $$('[data-rise]'));

    // the clock waits a second once it is well in view, so you see it start
    setStep(0);
    const cio = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        cio.disconnect();
        const wait = window.innerWidth >= 1024 ? 1700 : 1000;
        const a = window.setTimeout(() => setStep(1), wait),
          b = window.setTimeout(() => setStep(2), wait + 700);
        cleanups.push(() => {
          window.clearTimeout(a);
          window.clearTimeout(b);
        });
      },
      { threshold: 0.6 },
    );
    observe(cio, [$('.housing')!]);

    // the hypnogram draws, and a cropped phone scrolls to its part, once in view (landing.css)
    const once = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          once.unobserve(e.target);
        }),
      { threshold: 0.4 },
    );
    observe(once, $$('.hyp, .window'));

    on('scroll', onScroll, { passive: true });
    onScroll();
    shown = target;

    // one frame loop: the hero eases toward the scroll target, the beam follows, the floor bar loads
    const fast = iron.mode === 'webgl';
    let prev = 0,
      last2d = 0,
      fShown = 0,
      fSized = false,
      raf = 0;
    const loop = (ts: number) => {
      const dt = Math.min(64, ts - (prev || ts));
      prev = ts;
      if (section.getBoundingClientRect().bottom > 0) {
        shown += (target - shown) * (1 - Math.exp(-dt / 110));
        if (Math.abs(target - shown) < 0.0005) shown = target;
        iron.p = shown;
        iron.sway = Math.sin(ts / 2600) * 0.05;
        if (fast || ts - last2d > 50) {
          iron.draw();
          last2d = ts;
        }
        tally(shown);
      }
      if (window.innerWidth >= 1024) {
        const r = grid.getBoundingClientRect();
        if (r.bottom > -200 && r.top < window.innerHeight + 200) {
          const t = Math.max(0, Math.min(1, (window.innerHeight * 0.5 - r.top) / r.height));
          beam += (t - beam) * (1 - Math.exp(-dt / 120));
          grid.style.setProperty('--beam', beam.toFixed(4));
        }
      }
      const g = giant.getBoundingClientRect();
      if (g.top < window.innerHeight && g.bottom > 0) {
        if (!fSized) {
          floorBar.size();
          fSized = true;
        }
        const t = Math.max(0, Math.min(1, (window.innerHeight - g.top) / g.height));
        const before = fShown;
        fShown += (t - fShown) * (1 - Math.exp(-dt / 140));
        floorBar.sway = Math.sin(ts / 3200) * 0.03;
        floorBar.p = fShown;
        if (fast || Math.abs(fShown - before) > 0.002) floorBar.draw();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    cleanups.push(() => cancelAnimationFrame(raf));

    return () => cleanups.forEach((f) => f());
  }, []);
  return null;
}

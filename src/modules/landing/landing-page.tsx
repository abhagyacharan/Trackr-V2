import Image from 'next/image';
import Link from 'next/link';
import { TimeZoneCookie } from '@/modules/auth/components/time-zone-cookie';
import { WelcomeActions } from '@/modules/auth/components/welcome-actions';
import { HeroNote, LandingInstall } from './client-bits';
import {
  ExportDemo,
  LeaveDemo,
  LogSection,
  NightDemo,
  SoundSwitch,
  UnplugDemo,
  WeekDemo,
} from './demos';
import { LandingMotion } from './motion';
import { Read } from './read';
import { accessMailto, BENCH, benchChart, CLIMB, loadedKg } from './story';
import './landing.css';

export const PORTFOLIO_URL = 'https://abhagyacharan.xyz';
export const SOURCE_URL = 'https://github.com/abhagyacharan/Trackr-V2';

const FILLS = ['--accent', '--pr-fill', '--act-fill', '--good'] as const;
const css = (v: Record<`--${string}`, string | number>) => v as React.CSSProperties;

/**
 * Marks the page as live before it paints, so nothing drawn for the still version flashes: motion
 * is welcome and WebGL 2 exists. LandingMotion takes the mark back if the stage cannot start.
 */
const LIVE = `(function(){try{if('WebGL2RenderingContext' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&matchMedia('(min-height: 480px)').matches&&new URLSearchParams(location.search).get('gl')!=='0')document.documentElement.setAttribute('data-stage','wait')}catch(e){}})()`;

/** One of the app's screens in a phone, in the visitor's theme. */
function Phone({ screen, alt, eager }: { screen: string; alt: string; eager?: boolean }) {
  return (
    <div className="phone">
      {(['dark', 'light'] as const).map((t) => (
        <Image
          key={t}
          className={`t-${t}`}
          src={`/landing/${screen}-${t}.webp`}
          alt={alt}
          width={600}
          height={1298}
          sizes="340px"
          unoptimized
          loading={eager ? 'eager' : 'lazy'}
        />
      ))}
    </div>
  );
}

/** The bar from the side with n plates on each end: the logo's own drawing, for the still page. */
function StillBar({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 400 100" className="still-bar" aria-hidden="true">
      <rect x="0" y="46" width="400" height="8" rx="4" className="steel" />
      <rect x="112" y="36" width="8" height="28" rx="2" className="steel" />
      <rect x="280" y="36" width="8" height="28" rx="2" className="steel" />
      {FILLS.slice(0, n).map((c, i) => (
        <g key={c} style={{ fill: `var(${c})` }}>
          <rect x={90 - i * 22} y="2" width="19" height="96" rx="5" />
          <rect x={291 + i * 22} y="2" width="19" height="96" rx="5" />
        </g>
      ))}
    </svg>
  );
}

/** Between two sections: the plate you just read goes on the bar, the next one rolls in. */
function Runway({ i, children }: { i: number; children: string }) {
  return (
    <section className="runway" data-runway={i} aria-label={`${loadedKg(i + 1)} kg on the bar`}>
      <div className="pin">
        <div className="wrap">
          <p className="kg disp">
            <span data-kg={i}>{loadedKg(i + 1)}</span> kg
          </p>
          <Read className="next">{children}</Read>
          <StillBar n={i + 1} />
        </div>
      </div>
    </section>
  );
}

const month = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** Bench press over fourteen weeks; `every` thins the labels on the narrow drawing. */
function BenchChart({ w, h, every, name }: { w: number; h: number; every: number; name: string }) {
  const { points, path } = benchChart(w, h, { x: w > 600 ? 46 : 26, top: 64, foot: 40 });
  let n = 0;
  const total = points.filter((p) => p.pr).length;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={`bench ${name}`}
      role="img"
      aria-label={`Bench press from ${BENCH[0]!.kg} × ${BENCH[0]!.reps} in September to ${BENCH.at(-1)!.kg} × ${BENCH.at(-1)!.reps} in December, with ${total} personal records`}
    >
      <line x1="0" x2={w} y1={h - 26} y2={h - 26} className="base" />
      <path d={path} pathLength={1} />
      {points.map((p, i) => {
        const label = p.pr && (total - 1 - n++) % every === 0 && (every === 1 || i > 1);
        return (
          <g key={p.date} className={p.pr ? 'pt pr' : 'pt'} style={css({ '--i': i })}>
            <circle cx={p.x} cy={p.y} r={p.pr ? 9 : 4.5} />
            {label ? (
              <text x={p.x} y={p.y - 22} textAnchor="middle">
                {p.kg} × {p.reps}
              </text>
            ) : null}
          </g>
        );
      })}
      <text x="0" y={h - 4} className="when">
        {month(BENCH[0]!.date)}
      </text>
      <text x={w} y={h - 4} textAnchor="end" className="when">
        {month(BENCH.at(-1)!.date)}
      </text>
    </svg>
  );
}

/** Three sets, the last one the number you beat. Drawn twice: in ink, and in white on the plate. */
function Climb({ copy }: { copy?: boolean }) {
  return (
    <div className={copy ? 'pin on-plate' : 'pin'} aria-hidden={copy || undefined}>
      <div className="wrap">
        <p className="what">Incline dumbbell press, kg × reps</p>
        <ol className="nums disp">
          {CLIMB.map((s, i) => (
            <li key={s.kg} data-num={i}>
              <span>
                {s.kg}
                <i>×</i>
                {s.reps}
              </span>
            </li>
          ))}
        </ol>
        <ol className="says">
          {CLIMB.map((s, i) => (
            <li key={s.kg} data-num={i}>
              Set {i + 1}. {s.say}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const LINKS = [
  ['#log', 'Logging'],
  ['#prs', 'PRs'],
  ['#activity', 'Activity'],
  ['#streak', 'Streak'],
  ['#yours', 'Your data'],
] as const;

/**
 * 0a Home: the website at / for signed-out visitors (spec docs/specs/landing.md, design system
 * docs/design/site.md). Scrolling loads a bar: a section per plate, and each plate goes on both
 * ends once you have read it. Server-rendered and complete without script; LandingMotion
 * adds the 3D stage.
 */
export function LandingPage({
  google,
  next,
  error,
  deleted,
  contact,
  host,
}: {
  google: boolean;
  next?: string;
  error: { title: string; detail?: string } | null;
  deleted: boolean;
  /** Where Fitbit access requests go; null hides the button. */
  contact: string | null;
  /** The app's host, for "open it on your phone". */
  host: string;
}) {
  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  const signIn = `/signin${q}`;
  const access = contact ? accessMailto(contact) : null;
  return (
    <div className="lp" id="top">
      <script dangerouslySetInnerHTML={{ __html: LIVE }} />
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="nav">
        <div className="wrap">
          <a className="logo" href="#top" aria-label="Trackr, back to the top">
            {(['dark', 'light'] as const).map((t) => (
              <Image
                key={t}
                className={`colour t-${t}`}
                src={`/brand/trackr-horizontal-${t}.svg`}
                alt=""
                width={128}
                height={32}
                unoptimized
              />
            ))}
            <span className="mono" />
          </a>
          <nav className="links" aria-label="Sections">
            {LINKS.map(([href, label]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <p className="load" aria-hidden="true">
            <span data-load>{loadedKg(0)}</span> kg on the bar
          </p>
          <SoundSwitch />
          <Link className="btn btn-ghost signin" href={signIn}>
            Sign in
          </Link>
          <a className="btn btn-primary go" href="#join">
            Start free
          </a>
        </div>
      </header>

      <main id="main">
        <canvas className="stage" aria-hidden="true" />
        <section className="hero" aria-labelledby="hero-h">
          <div className="pin">
            <div className="wrap">
              <div className="words">
                <h1 className="disp" id="hero-h">
                  <span>Log the </span>
                  <span>number </span>
                  <span>
                    you <em>beat.</em>
                  </span>
                </h1>
                <HeroNote error={error} deleted={deleted} />
                <p className="lede">
                  A gym log for people who lift. Two taps between sets, records that flag
                  themselves, and a streak that forgives the days you miss.
                </p>
                <div className="cta">
                  <a className="btn btn-primary btn-big" href="#join">
                    Start free
                  </a>
                  <span className="alt">
                    <span className="q">Have an account? </span>
                    <Link href={signIn}>Sign in</Link>
                  </span>
                </div>
              </div>
              <div className="phones">
                <Phone
                  screen="lift"
                  alt="A lift in Trackr: bench press, best estimated 1-rep max 72.9 kg, a chart with PR days in red"
                  eager
                />
                <Phone
                  screen="today"
                  alt="Today in Trackr: Push day, a 3-week streak, habits and the workout with last time’s numbers"
                  eager
                />
              </div>
            </div>
          </div>
        </section>

        <section className="field yellow" id="log" aria-label="Logging">
          <LogSection />
        </section>
        <Runway i={0}>Yellow goes on, 15 a side. Next, the number you beat.</Runway>

        {/* the set count is part of it: three sets, and the third one is the PR */}
        <div id="prs">
          <section className="climb" aria-label="Three sets of incline dumbbell press">
            <Climb />
            <Climb copy />
          </section>
          <section className="field red" aria-labelledby="prs-h">
            <div className="wrap">
              <Read as="h2" className="disp" id="prs-h">
                That’s a PR. It flagged itself.
              </Read>
              <Read className="copy">
                Lift more than you ever have for that many reps and the set turns red: a personal
                record. Your best estimated 1-rep max counts too. You just log. Trackr remembers.
              </Read>
            </div>
            <figure className="chart" data-draw>
              <BenchChart w={1360} h={420} every={1} name="wide" />
              <BenchChart w={380} h={300} every={3} name="narrow" />
              <figcaption>
                Bench press, estimated 1-rep max. Big dots are PRs, marked by the app&apos;s own
                rules on made-up sets.
              </figcaption>
            </figure>
          </section>
        </div>
        <Runway i={1}>Red goes on. Next, everything that happens outside the gym.</Runway>

        <section className="field blue" id="activity" aria-labelledby="activity-h">
          <div className="wrap two">
            <div>
              <Read as="h2" className="disp" id="activity-h">
                Your lifts, next to how you slept.
              </Read>
              <Read className="copy">
                Connect a Fitbit through Google and your steps, active minutes, sleep, resting heart
                rate and heart rate variability sit beside your gym days. So when Thursday’s bench
                felt heavy, you can see why.
              </Read>
              <div className="gate">
                <h3>Invite-only for now</h3>
                <p>
                  The Fitbit link is still in testing with Google, so only accounts on the test list
                  can connect one. Everything else works without it.
                </p>
                {access ? (
                  <a className="btn btn-on" href={access}>
                    Request access
                  </a>
                ) : null}
              </div>
            </div>
            <Phone
              screen="activity"
              alt="The Activity screen: steps, calories, sleep, resting heart rate and heart rate variability"
            />
          </div>
          <div className="wrap" data-draw>
            <NightDemo />
          </div>
        </section>
        <Runway i={2}>Blue goes on. The last plate is for the days you don’t train.</Runway>

        <section className="field green" id="streak" aria-labelledby="streak-h">
          <div className="wrap">
            <Read as="h2" className="disp" id="streak-h">
              Miss a day. Keep the streak.
            </Read>
            <Read className="copy">
              Pick how many days you train a week, and hit that on whichever days suit you. Rest
              days never cost you a plate. Your split waits as well: skip Tuesday, and Wednesday’s
              workout is the one you missed.
            </Read>
            <WeekDemo />
          </div>
        </section>
        <Runway i={3}>That’s all four. Fully loaded.</Runway>

        <section className="yours" id="yours" aria-labelledby="yours-h">
          <div className="wrap">
            <Read as="h2" className="disp" id="yours-h">
              Your data. Your call.
            </Read>
            <div className="tiles">
              <div className="tile take">
                <div>
                  <h3>Take it all with you</h3>
                  <p>Export everything as JSON or CSV, any time, from Settings.</p>
                </div>
                <ExportDemo />
              </div>
              <div className="tile vow">
                <Read as="h3" className="disp">
                  No ads. Never sold. Not training anyone’s AI.
                </Read>
                <p>Trackr stores what you log so it can show it back to you.</p>
              </div>
              <div className="tile unfit">
                <div>
                  <h3>Unplug Fitbit</h3>
                  <p>Disconnect Google and every synced day is deleted.</p>
                </div>
                <UnplugDemo />
              </div>
              <div className="tile clean">
                <div>
                  <h3>Leave clean</h3>
                  <p>Delete your account and everything goes with it.</p>
                </div>
                <LeaveDemo />
              </div>
            </div>
            <p className="legal">
              <Link className="ul" href="/privacy">
                Privacy policy
              </Link>
              <Link className="ul" href="/terms">
                Terms
              </Link>
            </p>
          </div>
        </section>

        <section className="start" aria-labelledby="start-h">
          <div className="wrap">
            <div className="panel">
              <div>
                <Read as="h2" className="disp" id="start-h">
                  Start with today’s lift.
                </Read>
                <ol className="minute">
                  <li>Say how you train</li>
                  <li>Pick a split</li>
                  <li>Log your first set</li>
                </ol>
                <p className="free">About a minute. Free, with no ads, no trial and no card.</p>
              </div>
              <div className="join" id="join">
                <h3>Create your free account</h3>
                {/* a Google error shows once, in the hero, where the page opens */}
                <WelcomeActions google={google} next={next} error={null} />
                <LandingInstall host={host} />
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="floor" aria-label="Footer">
        <div className="wrap">
          <div className="top">
            <div>
              <p className="say disp">Free. Installable. Built by one lifter.</p>
              <div className="gc" aria-hidden="true">
                <span>Gym clock · your time</span>
                <svg className="seg7" id="gclock" viewBox="0 0 330 100" />
              </div>
            </div>
            <div className="cols">
              <div>
                <h2>Trackr</h2>
                <a className="ul" href="#log">
                  Logging
                </a>
                <a className="ul" href="#activity">
                  Activity
                </a>
                <a className="ul" href="#join">
                  Install
                </a>
                <Link className="ul" href={signIn}>
                  Sign in
                </Link>
              </div>
              <div>
                <h2>Your data</h2>
                <Link className="ul" href="/privacy">
                  Privacy policy
                </Link>
                <Link className="ul" href="/terms">
                  Terms
                </Link>
                <a className="ul" href="#yours">
                  Export and delete
                </a>
              </div>
              <div>
                <h2>Made by</h2>
                <a className="ul" href={PORTFOLIO_URL}>
                  Bhagya Charan Aela
                </a>
                <a className="ul" href={SOURCE_URL}>
                  Source on GitHub
                </a>
                {access ? (
                  <a className="ul" href={access}>
                    Request Fitbit access
                  </a>
                ) : null}
              </div>
            </div>
          </div>
          <div className="meta">
            <span>© {new Date().getFullYear()} Trackr</span>
            <span>Log the number you beat.</span>
          </div>
        </div>
        <div className="giant" aria-hidden="true">
          <span className="word disp">Trackr</span>
          <canvas id="floorbar" />
        </div>
      </footer>
      <TimeZoneCookie />
      <LandingMotion />
    </div>
  );
}

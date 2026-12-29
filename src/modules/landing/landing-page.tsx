import Image from 'next/image';
import Link from 'next/link';
import { TimeZoneCookie } from '@/modules/auth/components/time-zone-cookie';
import { WelcomeActions } from '@/modules/auth/components/welcome-actions';
import { HeroNote, LandingInstall } from './client-bits';
import { Lift, LogDemo, NightDemo, SoundSwitch, WeekDemo } from './demos';
import { LandingMotion } from './motion';
import { accessMailto, BENCH, benchChart, CLIMB, loadedKg, PLATE_KG } from './story';
import './landing.css';

export const PORTFOLIO_URL = 'https://abhagyacharan.xyz';
export const SOURCE_URL = 'https://github.com/abhagyacharan/Trackr-V2';

const FILLS = ['--pr-fill', '--act-fill', '--accent', '--good'] as const;
const INKS = ['--on-pr', '--on-act', '--on-accent', '--on-good'] as const;
const css = (v: Record<`--${string}`, string | number>) => v as React.CSSProperties;

/**
 * Marks the page as live before it paints, so nothing drawn for the still version flashes: motion
 * is welcome and WebGL 2 exists. LandingMotion takes the mark back if the stage cannot start.
 */
const LIVE = `(function(){try{if('WebGL2RenderingContext' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&matchMedia('(min-height: 480px)').matches&&new URLSearchParams(location.search).get('gl')!=='0')document.documentElement.setAttribute('data-stage','wait')}catch(e){}})()`;

/** A plate seen face on, for the still page: the same marks as the 3D ones. */
function StillPlate({ i }: { i: number }) {
  return (
    <svg
      viewBox="-100 -100 200 200"
      className="still-plate"
      style={css({ '--c': `var(${FILLS[i]!})`, '--on': `var(${INKS[i]!})` })}
      aria-hidden="true"
    >
      <circle r="100" className="f" />
      <circle r="83" className="s" />
      <circle r="78" className="f" />
      <circle r="27" className="hub" />
      <circle r="11" className="bore" />
      <text y="66" textAnchor="middle">
        {PLATE_KG[i]} KG
      </text>
    </svg>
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
function Runway({ i, children }: { i: number; children: React.ReactNode }) {
  return (
    <section className="runway" data-runway={i} aria-label={`${loadedKg(i + 1)} kg on the bar`}>
      <div className="pin">
        <div className="wrap">
          <p className="kg disp">
            <span data-kg={i}>{loadedKg(i + 1)}</span> kg
          </p>
          <p className="next">{children}</p>
          <StillBar n={i + 1} />
        </div>
      </div>
    </section>
  );
}

const VOWS = [
  [
    'No ads. Not sold.',
    'Trackr has no ads, does not sell your data and does not use it to train AI.',
  ],
  ['Take it all with you', 'Export everything as JSON or CSV, any time, from Settings.'],
  ['Unplug Fitbit', 'Disconnect Google and every synced day is deleted.'],
  ['Leave clean', 'Delete your account and everything goes with it.'],
] as const;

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
  ['#prs', 'PRs'],
  ['#night', 'Fitbit'],
  ['#log', 'Logging'],
  ['#streak', 'Streak'],
  ['#yours', 'Your data'],
] as const;

/**
 * 0a Home: the website at / for signed-out visitors (spec docs/specs/landing.md, design system
 * docs/design/site.md). The page is a barbell and scrolling loads it: a section per plate, and at
 * the end you lift what you loaded. Server-rendered and complete without script; LandingMotion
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
      <canvas className="stage" aria-hidden="true" />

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
        <section className="hero" aria-labelledby="hero-h">
          <div className="wrap">
            <h1 className="disp" id="hero-h">
              <span>Log the </span>
              <span>number </span>
              <span>
                you <em>beat.</em>
              </span>
            </h1>
            <div className="say">
              <HeroNote error={error} deleted={deleted} />
              <p className="lede">
                A gym log for people who lift. Two taps between sets, records that flag themselves,
                and a streak that forgives the days you miss.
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
          </div>
          <div className="still-row">
            {PLATE_KG.map((kg, i) => (
              <StillPlate key={kg} i={i} />
            ))}
          </div>
        </section>

        <section className="climb" aria-label="Three sets of incline dumbbell press">
          <Climb />
          <Climb copy />
        </section>

        <section className="field red" id="prs" aria-labelledby="prs-h">
          <div className="wrap">
            <h2 className="disp" id="prs-h">
              That&apos;s a PR. It flagged itself.
            </h2>
            <p className="copy">
              Lift more than you ever have for that many reps and the set turns red: a personal
              record. Your best estimated 1-rep max counts too. You just log. Trackr remembers.
            </p>
          </div>
          <figure className="chart" data-draw>
            <BenchChart w={1360} h={420} every={1} name="wide" />
            <BenchChart w={380} h={300} every={3} name="narrow" />
            <figcaption>
              Bench press, estimated 1-rep max. Big dots are PRs, marked by the app&apos;s own rules
              on made-up sets.
            </figcaption>
          </figure>
        </section>
        <Runway i={0}>Red goes on. Next, everything that happens outside the gym.</Runway>

        <section className="field blue" id="night" aria-labelledby="night-h">
          <div className="wrap two">
            <div>
              <h2 className="disp" id="night-h">
                Your lifts, next to how you slept.
              </h2>
              <p className="copy">
                Connect a Fitbit through Google and your steps, active minutes, sleep, resting heart
                rate and heart rate variability sit beside your gym days. So when Thursday&apos;s
                bench felt heavy, you can see why.
              </p>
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
            <div className="phone">
              {(['dark', 'light'] as const).map((t) => (
                <Image
                  key={t}
                  className={`t-${t}`}
                  src={`/landing/activity-${t}.webp`}
                  alt="The Activity screen: steps, calories, sleep, resting heart rate and heart rate variability"
                  width={600}
                  height={1298}
                  sizes="340px"
                  unoptimized
                  loading="lazy"
                />
              ))}
            </div>
          </div>
          <div className="wrap" data-draw>
            <NightDemo />
          </div>
        </section>
        <Runway i={1}>Blue goes on. Next, the part you do between sets.</Runway>

        <section className="field yellow" id="log" aria-labelledby="log-h">
          <div className="wrap two">
            <div>
              <h2 className="disp" id="log-h">
                Two taps. Back to the bar.
              </h2>
              <p className="copy">
                Weight and reps fill in from last time. Beat it or repeat it, tap Log set, put the
                phone down.
              </p>
              <p className="copy">
                No signal in the basement? Turn it off and try. Your sets save on the phone and sync
                when you&apos;re back.
              </p>
            </div>
            <LogDemo />
          </div>
        </section>
        <Runway i={2}>Yellow goes on. The last plate is for the days you don&apos;t train.</Runway>

        <section className="field green" id="streak" aria-labelledby="streak-h">
          <div className="wrap">
            <h2 className="disp" id="streak-h">
              Miss a day. Keep the streak.
            </h2>
            <p className="copy">
              Pick how many days you train a week, and hit that on whichever days suit you. Rest
              days never cost you a plate. Your split waits as well: skip Tuesday, and
              Wednesday&apos;s workout is the one you missed.
            </p>
            <WeekDemo />
          </div>
        </section>
        <Runway i={3}>That&apos;s all four. Fully loaded.</Runway>

        <section className="yours" id="yours" aria-labelledby="yours-h">
          <div className="wrap">
            <h2 className="disp" id="yours-h">
              Your data. Your bar.
            </h2>
            <dl>
              {VOWS.map(([t, d]) => (
                <div key={t}>
                  <dt>{t}</dt>
                  <dd>{d}</dd>
                </div>
              ))}
            </dl>
            <p className="legal">
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/terms">Terms</Link>
            </p>
          </div>
        </section>

        <section className="lift" id="lift" aria-labelledby="lift-h">
          <div className="wrap">
            <h2 className="disp" id="lift-h">
              You loaded it. Now lift it.
            </h2>
            <p className="copy">
              {loadedKg(4)} kg. It went on, plate by plate, while you read this page.
            </p>
            <StillBar n={4} />
            <Lift />
          </div>
        </section>

        <section className="start" aria-labelledby="start-h">
          <div className="wrap two">
            <div>
              <h2 className="disp" id="start-h">
                Start with today&apos;s lift.
              </h2>
              <p className="copy">
                It takes about a minute: say how you train, pick a split, log your first set. Free,
                with no ads, no trial and no card.
              </p>
            </div>
            <div className="join" id="join">
              <h3>Create your free account</h3>
              {/* a Google error shows once, in the hero, where the page opens */}
              <WelcomeActions google={google} next={next} error={null} />
              <LandingInstall host={host} />
            </div>
          </div>
        </section>
      </main>

      <footer className="foot" aria-label="Footer">
        <div className="wrap">
          <p className="by disp">Free. Installable. Built by one lifter.</p>
          <div className="cols">
            <div>
              <h2>Trackr</h2>
              <a href="#log">Logging</a>
              <a href="#night">Fitbit</a>
              <a href="#join">Install</a>
              <Link href={signIn}>Sign in</Link>
            </div>
            <div>
              <h2>Your data</h2>
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/terms">Terms</Link>
              <a href="#yours">Export and delete</a>
            </div>
            <div>
              <h2>Made by</h2>
              <a href={PORTFOLIO_URL}>Bhagya Charan Aela</a>
              <a href={SOURCE_URL}>Source on GitHub</a>
              {access ? <a href={access}>Request Fitbit access</a> : null}
            </div>
          </div>
        </div>
        <div className="word disp" aria-hidden="true">
          Trackr
        </div>
        <div className="wrap end">
          <span>© {new Date().getFullYear()} Trackr</span>
          <span>Log the number you beat.</span>
        </div>
      </footer>
      <TimeZoneCookie />
      <LandingMotion />
    </div>
  );
}

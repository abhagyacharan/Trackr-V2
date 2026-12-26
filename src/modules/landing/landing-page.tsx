import Image from 'next/image';
import Link from 'next/link';
import { TimeZoneCookie } from '@/modules/auth/components/time-zone-cookie';
import { WelcomeActions } from '@/modules/auth/components/welcome-actions';
import { HeroNote, LandingInstall } from './client-bits';
import { LandingMotion } from './motion';
import { liftMarkup } from './seg7';
import { accessMailto, CLOCK_STEPS, hypnogram } from './story';
import './landing.css';

export const PORTFOLIO_URL = 'https://abhagyacharan.xyz';
export const SOURCE_URL = 'https://github.com/abhagyacharan/Trackr-V2';

type Screen = 'split' | 'today' | 'log' | 'lift' | 'activity';

const ALT: Record<Screen, string> = {
  split: 'Trackr choosing a split: Push Pull Legs picked, with its days in order',
  today: "Trackr's Today screen: Push day, a 3-week streak, habits and the workout",
  log: 'Logging a set: 20 kg × 6 reps, marked as a PR',
  lift: "One lift's page: its chart and best sets",
  activity: 'The Activity screen: steps, calories, sleep, resting heart rate and HRV',
};

/**
 * A phone showing one screen. Below 1024 px it is cropped to the part the text talks about: the
 * phone rises and its screen scrolls to `pan` (a share of the screen's height) as it comes into view.
 */
function PhoneWindow({ screen, pan = 0 }: { screen: Screen; pan?: number }) {
  return (
    <div className="window" style={{ '--pan': `${pan}%` } as React.CSSProperties}>
      <div className="phone">
        <Shot screen={screen} />
      </div>
    </div>
  );
}

/** A screenshot of the app in the current theme (made-up data); the other theme's copy is never fetched. */
function Shot({ screen, eager = false }: { screen: Screen; eager?: boolean }) {
  return (
    <>
      {(['dark', 'light'] as const).map((t) => (
        <Image
          key={t}
          className={`t-${t}`}
          src={`/landing/${screen}-${t}.webp`}
          alt={ALT[screen]}
          width={600}
          height={1298}
          sizes="300px"
          unoptimized
          loading={eager ? 'eager' : 'lazy'}
        />
      ))}
    </>
  );
}

const STEPS: { screen: Screen; pan?: number; title: string; body: React.ReactNode }[] = [
  {
    screen: 'split',
    title: 'Your split, in order',
    body: (
      <>
        Full body, Upper/Lower, Push Pull Legs or a Bro split, then make it yours. Today shows{' '}
        <b>the day after the one you last trained</b>, so a skipped day never throws your week.
      </>
    ),
  },
  {
    screen: 'today',
    title: 'Today, ready when you are',
    body: (
      <>
        Open Trackr and today&apos;s workout is waiting, with <b>this week&apos;s plate filling</b>{' '}
        as you train and <b>your daily habits</b> to tick off: creatine, protein, water, whatever
        you track.
      </>
    ),
  },
  {
    screen: 'log',
    pan: 33.5,
    title: 'Two taps to log',
    body: (
      <>
        Weight and reps fill in from last time. Tap Log set. <b>No signal in the gym?</b> It saves
        on the phone and syncs when you&apos;re back.
      </>
    ),
  },
  {
    screen: 'lift',
    title: 'Watch it climb',
    body: (
      <>
        Every lift gets its chart, its best at every rep count and{' '}
        <b>every session you ever logged</b>.
      </>
    ),
  },
];

const VOWS = [
  [
    'No ads. Not sold.',
    'Trackr has no ads, does not sell your data and does not use it to train AI.',
  ],
  ['Take it all with you', 'Export everything as JSON or CSV, any time, from Settings.'],
  ['Unplug Fitbit', 'Disconnect Google and every synced day is deleted.'],
  ['Leave clean', 'Delete your account and everything goes with it.'],
] as const;

const FIRST = [
  ['--pr-fill', 'Free', 'No ads, no trial, no card.'],
  ['--act-fill', 'Installs like an app', 'From the browser. No app store.'],
  ['--accent', 'Works in the basement', "Logs offline, syncs when you're back."],
  ['--good', 'Yours to take', 'Export or delete it all, any time.'],
] as const;

const Lock = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

/**
 * 0a Home: the website at / for signed-out visitors (docs/design/screens/0a-home.html; spec
 * docs/specs/landing.md). Server-rendered and complete without script; LandingMotion adds the motion.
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
  const night = hypnogram();
  const nightPhone = hypnogram({ x0: 76, x1: 364, k: 0.8 });
  const [lastW, lastR] = CLOCK_STEPS[CLOCK_STEPS.length - 1];
  const access = contact ? accessMailto(contact) : null;
  return (
    <div className="lp rubber" id="top">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="nav">
        <div className="wrap">
          <a className="logo" href="#top" aria-label="Trackr, back to the top">
            {(['dark', 'light'] as const).map((t) => (
              <Image
                key={t}
                className={`t-${t}`}
                src={`/brand/trackr-horizontal-${t}.svg`}
                alt=""
                width={128}
                height={32}
                unoptimized
              />
            ))}
          </a>
          <nav className="links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#night">Fitbit</a>
            <a href="#yours">Your data</a>
            <a href="#start">Start</a>
          </nav>
          <span className="sp" />
          <Link className="btn btn-ghost signin" href={signIn}>
            Sign in
          </Link>
          <a className="btn btn-primary go" href="#join">
            Start free
          </a>
        </div>
      </header>

      <main id="main" className="rubber">
        {/* 1 · the iron */}
        <section className="iron" aria-labelledby="hero-h">
          <div className="pin">
            <canvas id="iron" aria-hidden="true" />
            <div className="over wrap">
              <h1 className="disp" id="hero-h">
                <span>Log the</span> <span>number</span>{' '}
                <span>
                  you <span className="beat">beat.</span>
                </span>
              </h1>
              <div className="gap" />
              <div className="low">
                <div className="say">
                  <HeroNote error={error} deleted={deleted} />
                  <p className="lede">
                    A gym log for people who lift. <b>Two taps between sets.</b> Records that flag
                    themselves. A streak that <b>forgives the days you miss.</b>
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
                <div className="tally" aria-live="polite">
                  <span className="wk disp" id="wk">
                    Empty bar
                  </span>
                  <span className="days" id="days" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="why" id="why">
                    Scroll to train. One plate goes on for every week you hit your training target.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2 · the clock */}
        <section className="clock" aria-labelledby="clock-h">
          <div className="wrap">
            <div className="housing" aria-hidden="true">
              <div className="bar">
                <span>
                  Incline dumbbell press<span className="unit"> · kg × reps</span>
                </span>
                <span className="lamp" id="lamp">
                  <i />
                  PR
                </span>
              </div>
              <svg
                className="seg7"
                id="seg"
                viewBox="0 0 640 160"
                dangerouslySetInnerHTML={{ __html: liftMarkup(lastW, lastR) }}
              />
              <div className="sub">
                {CLOCK_STEPS.map(([w, r]) => (
                  <span key={w}>
                    {w} × {r}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h2 className="disp big2" id="clock-h" data-rise>
                The PR <span className="r">flags itself.</span>
              </h2>
              <p className="copy" data-rise style={{ '--i': 1 } as React.CSSProperties}>
                Lift more than you ever have for that many reps and <b>the set turns red</b>: a PR,
                your new personal record. It counts your best estimated 1-rep max too. You just log;
                Trackr remembers.
              </p>
            </div>
          </div>
        </section>

        {/* 3 · how it works */}
        <section className="book" id="how" aria-labelledby="how-h">
          <div className="wrap">
            <h2 className="disp head" id="how-h" data-rise>
              How it <span>works</span>
            </h2>
            <div className="cols">
              <ol className="grid">
                {STEPS.map((s, i) => (
                  <li key={s.screen} className={i === 0 ? 'step cur' : 'step'}>
                    <div>
                      <span className="n" aria-hidden="true">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <h3>{s.title}</h3>
                      <p>{s.body}</p>
                    </div>
                    <PhoneWindow screen={s.screen} pan={s.pan} />
                  </li>
                ))}
              </ol>
              <div className="stage" aria-hidden="true">
                <div className="phone">
                  {STEPS.map((s, i) => (
                    <div key={s.screen} className={i === 0 ? 'screen on' : 'screen'}>
                      <Shot screen={s.screen} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 · the night */}
        <section className="night" id="night" aria-labelledby="night-h">
          <div className="wrap split">
            <div className="txt">
              <p className="k">With a Fitbit</p>
              <h2 className="disp" id="night-h" data-rise>
                Your lifts, next to <br />
                how you slept.
              </h2>
              <p className="p" data-rise style={{ '--i': 1 } as React.CSSProperties}>
                Connect a Fitbit through Google and Trackr puts{' '}
                <b>steps, active minutes, calories and distance</b>, plus{' '}
                <b>sleep, resting heart rate and heart rate variability</b>, beside your gym days.
                So when Thursday&apos;s bench felt heavy, you can see why.
              </p>
              <div className="gate" data-rise style={{ '--i': 2 } as React.CSSProperties}>
                <p className="gt">
                  <Lock />
                  Invite-only for now
                </p>
                <p>
                  Trackr&apos;s Fitbit link is still in testing with Google, so only accounts on the
                  test list can connect one. Everything else works without it.
                </p>
                {access ? (
                  <>
                    <p className="sub">Want in? Ask the maker to add your Google account.</p>
                    <a className="btn btn-white" href={access}>
                      Request access
                    </a>
                  </>
                ) : null}
              </div>
            </div>
            <div className="shot" data-rise style={{ '--i': 1 } as React.CSSProperties}>
              <PhoneWindow screen="activity" pan={26.5} />
            </div>
          </div>
          <svg
            className="hyp hyp-wide"
            viewBox="0 0 1440 260"
            preserveAspectRatio="none"
            role="img"
            aria-label="A night's sleep from 23:18 to 06:52, moving between awake, REM, light and deep sleep"
          >
            <g className="grid">
              {night.rows.map((y) => (
                <line key={y} x1="60" x2="1380" y1={y} y2={y} />
              ))}
            </g>
            {night.labels.map(([n, y]) => (
              <text key={n} x="8" y={y + 4}>
                {n}
              </text>
            ))}
            <path d={night.path} pathLength={1} />
            <text x="60" y="246">
              23:18
            </text>
            <text x="1340" y="246">
              06:52
            </text>
          </svg>
          {/* the same night drawn for a phone, so its labels stay readable */}
          <svg
            className="hyp hyp-phone"
            viewBox="0 0 384 204"
            role="img"
            aria-label="A night's sleep from 23:18 to 06:52, moving between awake, REM, light and deep sleep"
          >
            <g className="grid">
              {nightPhone.rows.map((y) => (
                <line key={y} x1="76" x2="364" y1={y} y2={y} />
              ))}
            </g>
            {nightPhone.labels.map(([n, y]) => (
              <text key={n} x="20" y={y + 4} textAnchor="start">
                {n}
              </text>
            ))}
            <path d={nightPhone.path} pathLength={1} />
            <text x="76" y="194">
              23:18
            </text>
            <text x="364" y="194" textAnchor="end">
              06:52
            </text>
          </svg>
        </section>

        {/* 5 · your data */}
        <section className="yours" id="yours" aria-labelledby="yours-h">
          <div className="wrap">
            <h2 className="disp" id="yours-h" data-rise>
              Your data.
              <br />
              <span>Your bar.</span>
            </h2>
            <ol className="vows">
              {VOWS.map(([t, d], i) => (
                <li key={t} data-rise style={{ '--i': i } as React.CSSProperties}>
                  <span className="n" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="t">{t}</span>
                  <span className="d">{d}</span>
                </li>
              ))}
            </ol>
            <div className="legal-links">
              <Link className="btn btn-secondary" href="/privacy">
                Privacy policy
              </Link>
              <Link className="btn btn-ghost" href="/terms">
                Terms
              </Link>
            </div>
          </div>
        </section>

        {/* 6 · start */}
        <section className="start" id="start" aria-labelledby="start-h">
          <div className="wrap">
            <div className="card" data-rise>
              <div className="pitch">
                <h2 className="disp" id="start-h">
                  Start with today&apos;s <span>lift.</span>
                </h2>
                <p className="sub">
                  About a minute: say how you train, pick a split, log your first set. The bar
                  starts loading this week.
                </p>
                <ul className="first">
                  {FIRST.map(([c, b, s]) => (
                    <li key={b} style={{ '--c': `var(${c})` } as React.CSSProperties}>
                      <b>{b}</b>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="join" id="join">
                {(['dark', 'light'] as const).map((t) => (
                  <Image
                    key={t}
                    className={`mark t-${t}`}
                    src={`/brand/trackr-mark-${t}.svg`}
                    alt=""
                    width={72}
                    height={72}
                    unoptimized
                  />
                ))}
                <p className="jt disp">Create your free account</p>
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
                <a href="#how">How it works</a>
                <a href="#night">Fitbit</a>
                <a href="#start">Install</a>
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

import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Euler,
  FrontSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Quaternion,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  clamp,
  HALF,
  knurl,
  plateBody,
  plateHub,
  plateLetters,
  shaft,
  SHAFT_HALF,
  SHOULDER,
  SLEEVE,
  sleeve,
  SLOT,
} from './geometry';
import { liftAtRest, newLift, stepLift, type LiftEvent } from './lift-sim';
import { atRest, stepRollers, type Roller } from './roll';
import {
  clamp01,
  coveredAt,
  coveringPlate,
  leavesAt,
  PLATES,
  plateState,
  pullBack,
  type PageLayout,
} from './timeline';

/**
 * The website's 3D scene (0a Home): four calibrated plates and a barbell on one transparent canvas
 * fixed behind the page. World units are CSS px at z = 0, so poses line up with the page's own
 * layout. The page decides what scroll means (timeline.ts); this draws it, and draws only when
 * something moved. Colours come from the tokens.
 */

export const KG = [25, 20, 15, 10] as const;
const FILL = ['--pr-fill', '--act-fill', '--accent', '--good'] as const;
const ON = ['--on-pr', '--on-act', '--on-accent', '--on-good'] as const;

export type StageEvents = {
  /** Plate i slid home (or left the bar when scrolling back). */
  onSeat?: (i: number, on: boolean) => void;
  /** Two plates knocked together, 0..1. */
  onKnock?: (strength: number) => void;
  onLift?: (e: Exclude<LiftEvent, null>) => void;
};

export type Stage = {
  /** Draws if anything changed. `y` is the eased scroll, `raw` the page's own. */
  frame: (y: number, raw: number, dt: number) => void;
  layout: (l: PageLayout) => void;
  recolour: () => void;
  /** The pointer, -1..1 across the view; the bar leans to it. */
  point: (x: number, y: number) => void;
  /** The plate under a point of the view, or -1. */
  pick: (x: number, y: number) => number;
  grab: (i: number, x: number) => void;
  drag: (x: number) => void;
  drop: () => void;
  hold: (on: boolean) => void;
  /** The covering plate's edge as a circle in the view, while one rolls in. */
  readonly edge: { x: number; y: number; r: number } | null;
  dispose: () => void;
};

const FOV = 30;
/** The hero's floor line, as a share of its height. */
const HERO_FLOOR = 0.955;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** A studio for the steel to reflect: a dark room with softboxes. */
function studio(renderer: WebGLRenderer) {
  const room = new Scene();
  const wall = new Mesh(
    new BoxGeometry(20, 20, 20),
    new MeshBasicMaterial({ color: 0x4a4743, side: BackSide }),
  );
  room.add(wall);
  const box = (w: number, h: number, x: number, y: number, z: number, power: number) => {
    const m = new Mesh(
      new PlaneGeometry(w, h),
      new MeshBasicMaterial({ color: new Color(power, power * 0.98, power * 0.94) }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  box(12, 5, 0, 9, 3, 7);
  box(3, 10, -9, 1, 4, 5);
  box(2, 9, 9, 2, 1, 4);
  box(9, 1.4, 0, -2, 9.5, 1.6);
  const pm = new PMREMGenerator(renderer);
  const map = pm.fromScene(room, 0.02).texture;
  pm.dispose();
  room.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as MeshBasicMaterial).dispose();
    }
  });
  return map;
}

type Plate = {
  root: Group;
  body: MeshStandardMaterial;
  letters: MeshStandardMaterial;
  hub: MeshStandardMaterial;
  fill: Color;
  on: Color;
  /** Where it rolls: angle that keeps the letters upright at rest. */
  spin: number;
  seated: boolean;
};

export function createStage(
  canvas: HTMLCanvasElement,
  events: StageEvents = {},
  /** Draw even without a graphics card (tests); otherwise a slow software GL throws here. */
  anyGL = false,
): Stage {
  const phone = () => W < 760;
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: !anyGL,
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  const light = studio(renderer);
  scene.environment = light;
  scene.environmentIntensity = 0.62;
  const camera = new PerspectiveCamera(FOV, 1, 10, 10000);
  const sun = new DirectionalLight(0xfffaf0, 2.2);
  sun.castShadow = true;
  // wide enough that a plate's face does not shade itself
  sun.shadow.bias = -0.0016;
  sun.shadow.normalBias = 2;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target, new AmbientLight(0xffffff, 0.45));

  let W = 1,
    H = 1,
    camZ = 1000;
  let page: PageLayout | null = null;
  let dirty = true;

  /* ---------- the parts ---------- */
  const seg = window.innerWidth < 760 ? 112 : 160;
  const gBody = plateBody(seg),
    gHub = plateHub(64);
  const steel = new MeshStandardMaterial({ color: 0xc9c6c0, metalness: 1, roughness: 0.24 });
  const shaftMat = new MeshStandardMaterial({
    color: 0xb9b5ae,
    metalness: 1,
    roughness: 0.38,
    normalMap: knurl(),
    normalScale: new Vector2(0.55, 0.55),
  });
  const black = new MeshStandardMaterial({ color: 0x1b1a19, metalness: 0.4, roughness: 0.5 });

  const makePlate = (i: number, letters: BufferGeometry): Plate => {
    const body = new MeshStandardMaterial({ roughness: 0.52, metalness: 0, envMap: light });
    const ink = new MeshStandardMaterial({ roughness: 0.45, metalness: 0, envMap: light });
    const hub = new MeshStandardMaterial({ metalness: 1, roughness: 0.3, envMap: light });
    const root = new Group();
    for (const m of [new Mesh(gBody, body), new Mesh(gHub, hub), new Mesh(letters, ink)]) {
      m.castShadow = m.receiveShadow = true;
      // by default the back casts, and a thin plate then shades its own face
      m.material.shadowSide = FrontSide;
      root.add(m);
    }
    root.visible = false;
    root.userData.i = i;
    scene.add(root);
    return {
      root,
      body,
      letters: ink,
      hub,
      fill: new Color(),
      on: new Color(),
      spin: 0,
      seated: false,
    };
  };
  const gLetters = KG.map(plateLetters);
  const plates = KG.map((_, i) => makePlate(i, gLetters[i]!));
  /** The same four on the bar's far end. */
  const twins = KG.map((_, i) => makePlate(i, gLetters[i]!));

  const bar = new Group();
  const gShaft = shaft();
  const shaftRest = (gShaft.attributes.position!.array as Float32Array).slice();
  const shaftMesh = new Mesh(gShaft, shaftMat);
  shaftMesh.frustumCulled = false;
  const gSleeve = sleeve(),
    gClamp = clamp();
  const end = (dir: 1 | -1) => {
    const g = new Group();
    const s = new Mesh(gSleeve, steel);
    const c = new Mesh(gClamp, black);
    g.add(s, c);
    // the far end is the near one turned half way round, so its plates face outward too
    if (dir < 0) g.rotation.y = Math.PI;
    bar.add(g);
    s.castShadow = s.receiveShadow = c.castShadow = c.receiveShadow = true;
    return { g, c, dir };
  };
  const right = end(1),
    left = end(-1);
  shaftMesh.castShadow = shaftMesh.receiveShadow = true;
  bar.add(shaftMesh);
  bar.visible = false;
  scene.add(bar);

  const floor = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.4 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  /* ---------- chalk ---------- */
  const DUST = 260;
  const dust = Array.from({ length: DUST }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
  }));
  const gDust = new BufferGeometry();
  gDust.setAttribute('position', new BufferAttribute(new Float32Array(DUST * 3), 3));
  gDust.setAttribute('color', new BufferAttribute(new Float32Array(DUST * 4), 4));
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  {
    const g = puff.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,.9)');
    r.addColorStop(0.4, 'rgba(255,255,255,.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }
  const mDust = new PointsMaterial({
    map: new CanvasTexture(puff),
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    sizeAttenuation: false,
  });
  const dustPoints = new Points(gDust, mDust);
  dustPoints.frustumCulled = false;
  dustPoints.visible = false;
  scene.add(dustPoints);
  let dustLive = false,
    dustNext = 0;
  const chalk = (x: number, y: number, z: number, n: number, power: number, wide: number) => {
    for (let k = 0; k < n; k++) {
      const d = dust[dustNext++ % DUST]!;
      const a = Math.random() * Math.PI;
      const s = power * (0.25 + Math.random() * 0.75);
      d.x = x + (Math.random() - 0.5) * wide;
      d.y = y + (Math.random() - 0.3) * wide * 0.25;
      d.z = z + (Math.random() - 0.5) * 60;
      d.vx = Math.cos(a) * s;
      d.vy = Math.sin(a) * s * 0.7;
      d.vz = (Math.random() - 0.5) * s * 0.5;
      d.life = 0.7 + Math.random() * 0.7;
    }
    dustLive = true;
  };
  const chalkInk = new Color();
  const stepDust = (dt: number) => {
    if (!dustLive) return;
    const p = gDust.attributes.position!.array as Float32Array,
      c = gDust.attributes.color!.array as Float32Array;
    dustLive = false;
    dust.forEach((d, k) => {
      if (d.life > 0) {
        d.life -= dt;
        const drag = Math.exp(-dt * 3.2);
        d.vx *= drag;
        d.vz *= drag;
        d.vy = d.vy * drag - 40 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        dustLive = true;
      }
      p.set([d.x, d.y, d.z], k * 3);
      c.set([chalkInk.r, chalkInk.g, chalkInk.b, Math.max(0, Math.min(1, d.life)) * 0.22], k * 4);
    });
    gDust.attributes.position!.needsUpdate = true;
    gDust.attributes.color!.needsUpdate = true;
    dustPoints.visible = dustLive;
    dirty = true;
  };

  /* ---------- colours ---------- */
  const recolour = () => {
    [plates, twins].forEach((set) =>
      set.forEach((p, i) => {
        p.fill.set(token(FILL[i]!));
        p.on.set(token(ON[i]!));
      }),
    );
    const day = document.documentElement.dataset.theme === 'light';
    (floor.material as ShadowMaterial).opacity = day ? 0.26 : 0.55;
    chalkInk.set(token(day ? '--muted' : '--ink'));
    dirty = true;
  };
  /** `flat` 1 paints the whole plate in its token, so words on it keep their contrast. */
  const paint = (p: Plate, flat: number) => {
    p.body.color.copy(p.fill).multiplyScalar(1 - flat * 0.94);
    p.body.emissive.copy(p.fill);
    p.body.emissiveIntensity = flat * 0.94;
    p.letters.color
      .copy(p.on)
      .lerp(p.fill, flat)
      .multiplyScalar(1 - flat * 0.9);
    p.letters.emissive.copy(p.fill);
    p.letters.emissiveIntensity = flat * 0.8;
    p.hub.color
      .set(0xd4d1cb)
      .lerp(p.fill, flat)
      .multiplyScalar(1 - flat * 0.9);
    p.hub.metalness = 1 - flat;
    p.hub.emissive.copy(p.fill);
    p.hub.emissiveIntensity = flat * 0.83;
    // no shine on a covering plate: it would lift the colour under the words
    for (const mat of [p.body, p.letters, p.hub]) {
      mat.envMapIntensity = 0.62 * (1 - flat);
      mat.roughness = mix(mat === p.hub ? 0.3 : 0.5, 1, flat);
    }
  };

  /* ---------- size ---------- */
  const world = (sx: number, sy: number, z = 0) => {
    const k = (camZ - z) / camZ;
    return new Vector3((sx - W / 2) * k, (H / 2 - sy) * k, z);
  };
  const size = () => {
    W = canvas.clientWidth || 1;
    H = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone() ? 1.75 : 2));
    renderer.setSize(W, H, false);
    camZ = H / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.aspect = W / H;
    camera.near = camZ * 0.1;
    camera.far = camZ * 6;
    camera.position.set(0, 0, camZ);
    camera.updateProjectionMatrix();
    const reach = Math.max(W, H) * 0.85;
    sun.position.set(-W * 0.32, H * 1.05, camZ * 0.62);
    sun.shadow.camera.left = -reach;
    sun.shadow.camera.right = reach;
    sun.shadow.camera.top = reach;
    sun.shadow.camera.bottom = -reach;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = camZ * 4;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.setScalar(phone() ? 1024 : 2048);
    mDust.size = (phone() ? 28 : 46) * renderer.getPixelRatio();
    floor.scale.set(W * 5, camZ * 3, 1);
    setHomes(true);
    dirty = true;
  };

  /* ---------- the plates on the floor (hero and footer) ---------- */
  const rollers: Roller[] = KG.map((_, i) => ({
    x: 0,
    v: 0,
    home: 0,
    r: 1,
    lane: i % 2,
    grab: null,
  }));
  let entered = false;
  const YAW = -0.2;
  /** In the footer the four stand side by side on the word; in the hero they overlap in two lanes. */
  let onWord = false;
  const wall = () => {
    if (onWord) return { r: W * 0.112, at: [0.146, 0.382, 0.618, 0.854].map((a) => a * W) };
    const small = phone();
    // as big as the room under the words allows
    const room = page ? (page.hero * HERO_FLOOR - page.words) / 2.12 : H * 0.2;
    const r = Math.max(44, Math.min(room, small ? W * 0.3 : W * 0.15));
    // front lane: red and yellow; back lane: blue and green
    const at = small ? [0.22, 0.52, 0.84, 1.13] : [0.135, 0.385, 0.635, 0.885];
    return { r, at: at.map((a) => a * W) };
  };
  function setHomes(jump: boolean) {
    const { r, at } = wall();
    rollers.forEach((b, i) => {
      b.r = r;
      b.lane = onWord ? 0 : i % 2;
      b.home = at[i]! - W / 2;
      if (jump && entered) b.x = b.home;
    });
  }
  const laneZ = (lane: number, r: number) => (lane ? -r * 0.95 : 0);

  /* ---------- poses ---------- */
  const q = new Quaternion(),
    q2 = new Quaternion(),
    v = new Vector3(),
    v2 = new Vector3(),
    s = new Vector3(),
    m = new Matrix4(),
    Z = new Vector3(0, 0, 1),
    Y = new Vector3(0, 1, 0);

  /** The covering plate: its hub low on the right, out of the way of the words. */
  const cover = () => {
    const cx = W * (phone() ? 1.05 : 0.98),
      cy = H * (phone() ? 1.12 : 1.22);
    return { cx, cy, r: Math.hypot(cx, cy) * 1.035 };
  };
  let edge: Stage['edge'] = null;

  const coverPose = (enter: number, turnedPx: number) => {
    const c = cover();
    const from = -c.r * 1.02;
    const x = mix(from, c.cx, enter);
    const angle = (c.cx - x) / c.r - turnedPx / c.r + 0.5;
    return { x, y: c.cy, r: c.r, angle };
  };

  const kick = { y: 0, v: 0 };
  let px = 0,
    py = 0,
    lean = 0,
    leanY = 0;
  const lift = newLift();
  let holding = false;

  /**
   * The whole bar, end to end, as large as the screen takes: the near end looks bigger than the
   * far one, so its size and its middle are found from where the two ends land on the screen.
   */
  const fitWhole = (yaw: number, pitch: number, z: number) => {
    const turn = new Euler(pitch, yaw, 0);
    const tip = SHAFT_HALF + SLEEVE;
    const plate = SHAFT_HALF + SHOULDER + SLOT * PLATES;
    // the tips, and the edges of the outermost plates, which stick out further once it is turned
    const side = (e: number) =>
      [new Vector3(e * tip, 0, 0), new Vector3(e * plate, 0, -1), new Vector3(e * plate, 0, 1)].map(
        (p) => p.applyEuler(turn),
      );
    const far = side(-1),
      near = side(1);
    const max = H * 0.17 * ((camZ - z) / camZ);
    const span = W * (phone() ? 0.94 : 0.84);
    let lo = 0,
      hi = max,
      x = 0;
    for (let i = 0; i < 18; i++) {
      const r = i ? (lo + hi) / 2 : max;
      const at = (p: Vector3) => ((x + r * p.x) * camZ) / (camZ - z - r * p.z);
      let wide = 0;
      for (let n = 0; n < 6; n++) {
        const l = Math.min(...far.map(at)),
          m = Math.max(...near.map(at));
        wide = m - l;
        x -= ((l + m) / 2) * ((camZ - z) / camZ);
      }
      if (wide > span) hi = r;
      else lo = r;
      if (!i && wide <= span) break;
    }
    return { r: lo, x };
  };

  const placeBar = (pull: number, dy: number, lifting: boolean) => {
    const small = phone();
    const z = -H * 0.75;
    const k = (camZ - z) / camZ;
    // close on one sleeve, then the whole bar
    const near = Math.min(W * (small ? 0.34 : 0.17), H * 0.27);
    // the narrower the screen, the more the bar turns towards you
    const turned = small ? -0.98 : W < H ? -0.7 : -0.36;
    const whole = fitWhole(turned, 0.1, z);
    const r = mix(near * k, whole.r, pull);
    const yaw = mix(small ? -0.78 : -0.62, turned, pull) + lean * 0.07;
    const pitch = mix(0.2, 0.1, pull) + leanY * 0.04;
    bar.rotation.set(pitch, yaw, 0);
    bar.scale.setScalar(r);
    const sx = mix(small ? 0.56 : 0.6, 0.5, pull) * W + (whole.x / k) * pull,
      sy = mix(small ? 0.62 : 0.66, small ? 0.56 : 0.64, pull) * H + dy;
    // in the close view the middle of the sleeve sits at that point; in the wide one the bar's middle
    v.set((SHAFT_HALF + SHOULDER + 0.45) * (1 - pull), 0, 0)
      .multiplyScalar(r)
      .applyEuler(bar.rotation);
    bar.position.copy(world(sx, sy, z)).sub(v);
    bar.position.y += kick.y * r;
    const base = bar.position.y;
    // bent, the outermost plates hang lowest: they stay on the floor and the middle rises
    if (lifting) bar.position.y += (lift.h + Math.max(0, lift.bend) * 2) * r;
    bendBar(lifting ? lift.bend : kick.y * 0.5);
    for (const e of [right, left]) {
      e.c.position.x = SHOULDER + SLOT * PLATES + 0.004 + (1 - ease(pull)) * 2.2;
      e.c.visible = pull > 0.02;
    }
    floor.position.y = base - r * 1.0;
    floor.position.z = z;
    bar.updateMatrixWorld(true);
  };

  let bent = NaN;
  function bendBar(b: number) {
    const HANDS = 0.9;
    const span = SHAFT_HALF - HANDS;
    const sag = (x: number) => {
      const t = Math.max(0, (Math.abs(x) - HANDS) / span);
      return -b * t * t;
    };
    if (b !== bent) {
      bent = b;
      const p = gShaft.attributes.position!;
      for (let k = 0; k < p.count; k++) p.setY(k, shaftRest[k * 3 + 1]! + sag(shaftRest[k * 3]!));
      p.needsUpdate = true;
    }
    const slope = (2 * b) / span;
    right.g.position.set(SHAFT_HALF, -b, 0);
    right.g.rotation.set(0, 0, -slope);
    left.g.position.set(-SHAFT_HALF, -b, 0);
    left.g.rotation.set(0, Math.PI, -slope);
  }

  /** A slot on a sleeve as a world matrix; `out` slides it off the end. */
  const slot = (e: typeof right, i: number, out: number, spin: number) => {
    m.makeRotationAxis(Y, Math.PI / 2);
    m.multiply(new Matrix4().makeRotationAxis(Z, spin));
    m.setPosition(SHOULDER + SLOT * (i + 0.5) + out, 0, 0);
    return m.premultiply(e.g.matrixWorld);
  };

  /* ---------- a frame ---------- */
  let last = '';
  let lastY = 0;
  let covering = -1;
  const frame = (y: number, raw: number, dt: number) => {
    if (!page) return;
    const l = page;
    const cut = Math.abs(y - lastY) > H * 0.5; // a jump, not a scroll
    lastY = y;
    lean += (px - lean) * (1 - Math.exp(-dt * 5));
    leanY += (py - leanY) * (1 - Math.exp(-dt * 5));

    const heroOff = raw,
      footLine = l.floor - raw,
      nearFoot = raw > l.lift.top + l.lift.height * 0.5;
    const showHero = heroOff < H * 1.15;
    const showFoot = nearFoot && footLine < H * 1.2 && footLine > -H * 0.4;
    const onFloor = showHero || showFoot;
    if (onFloor && onWord !== showFoot) {
      onWord = showFoot;
      setHomes(true);
    }

    /* moving parts that need time, not scroll */
    if (onFloor) {
      if (!entered) {
        entered = true;
        rollers.forEach((b, i) => {
          // in from the left in a line, the first to arrive goes furthest
          b.x = -W / 2 - b.r * (1.6 + (i % 2 ? 0.6 : 0)) - (PLATES - 1 - i) * b.r * 1.7;
          b.v = W * 0.5;
        });
      }
      if (!atRest(rollers)) {
        const hit = stepRollers(rollers, dt);
        if (hit > 90) events.onKnock?.(clamp01(hit / 1800));
        dirty = true;
      }
    }
    kick.v += (-kick.y * 420 - kick.v * 15) * dt;
    kick.y += kick.v * dt;
    if (Math.abs(kick.y) > 0.0005 || Math.abs(kick.v) > 0.01) dirty = true;
    else kick.y = kick.v = 0;
    if (holding || !liftAtRest(lift)) {
      const e = stepLift(lift, holding, dt);
      dirty = true;
      if (e) {
        events.onLift?.(e);
        if (e === 'lock' || e === 'land') {
          // off the hands at lockout, from under both stacks when it lands
          const at = e === 'lock' ? 0.75 : SHAFT_HALF + 0.5;
          for (const side of [-at, at]) {
            v.set(side, e === 'lock' ? 0 : -1 - lift.h, 0);
            bar.localToWorld(v);
            chalk(v.x, v.y, v.z + 90, e === 'lock' ? 44 : 64, W * 0.3, bar.scale.x * 0.9);
          }
        }
      }
    }
    stepDust(dt);

    const key = `${y.toFixed(1)}|${raw}|${lean.toFixed(3)}|${leanY.toFixed(3)}`;
    if (key === last && !dirty) return;
    last = key;
    dirty = false;

    covering = coveringPlate(y, l);
    edge = null;
    const pull = pullBack(y, l);
    const lastRunway = l.runways[PLATES - 1]!;
    const leaveBar = lastRunway.top + lastRunway.height - H; // the page takes the bar with it here
    const inLift = raw > (leaveBar + l.lift.top) / 2;
    const dy = inLift ? l.lift.top - raw : -Math.max(0, raw - leaveBar);
    const barOn =
      !onFloor && covering < 0 && y > leavesAt(0, l) - 1 && Math.abs(dy) < H * 1.3 && !showFoot;
    bar.visible = barOn;
    if (barOn) placeBar(pull, dy, inLift);

    for (let i = 0; i < PLATES; i++) {
      const p = plates[i]!,
        t = twins[i]!;
      p.root.visible = t.root.visible = false;
      const st = plateState(i, y, l);

      if (onFloor) {
        const b = rollers[i]!;
        const z = laneZ(b.lane, b.r);
        // as the hero scrolls away its plates roll off to the right; the footer's roll in from the left
        const away = showHero && !showFoot ? clamp01(heroOff / (H * 0.95)) : 0;
        const come = showFoot ? 1 - easeOut(clamp01((H * 1.1 - footLine) / (H * 0.3))) : 0;
        const x = b.x + away * away * W * (0.9 + i * 0.16) - come * W * (1.5 - i * 0.12);
        const line = showFoot ? footLine : l.hero * HERO_FLOOR - heroOff;
        const yaw = onWord ? 0 : YAW;
        v.set(x, 0, onWord ? 0 : z).applyAxisAngle(Y, yaw);
        const base = world(W / 2, line, 0);
        p.root.position.set(v.x, base.y + b.r, v.z - b.r * (onWord ? HALF : 0.2));
        p.root.scale.setScalar(b.r);
        p.root.quaternion
          .setFromAxisAngle(Y, yaw)
          .multiply(q.setFromAxisAngle(Z, -(x - b.home) / b.r));
        p.root.visible = true;
        if (i === 0) {
          floor.position.set(0, base.y, 0);
        }
        paint(p, 0);
        continue;
      }

      if (st.enter <= 0) continue;
      if (st.seat <= 0) {
        // rolling in, or covering the screen while its section scrolls by
        if (st.enter >= 1 && covering !== i) continue;
        const c = coverPose(
          easeOut(st.enter) * 0.35 + st.enter * 0.65,
          Math.max(0, y - coveredAt(i, l)) * 0.55,
        );
        const depth = c.r * HALF * 0.35;
        p.root.position.copy(world(c.x, c.y, -depth));
        p.root.scale.set(c.r, c.r, c.r * 0.35);
        p.root.quaternion.setFromAxisAngle(Z, c.angle);
        p.root.visible = true;
        p.spin = c.angle;
        paint(p, 1);
        if (st.enter < 1) edge = { x: c.x, y: c.y, r: c.r };
        continue;
      }
      if (!bar.visible) continue;

      // leaving for the bar: shrink and turn to the end of the sleeve, then slide home
      const c = coverPose(1, (leavesAt(i, l) - coveredAt(i, l)) * 0.55);
      const go = clamp01(st.seat / 0.66),
        slide = clamp01((st.seat - 0.66) / 0.34);
      const out = (1 - slide * slide) * 1.9;
      slot(right, i, out, c.angle).decompose(v, q, s);
      const g = ease(go);
      if (go < 1) {
        v2.copy(world(c.x, c.y, -c.r * HALF * 0.35));
        q2.setFromAxisAngle(Z, c.angle);
        p.root.position.lerpVectors(v2, v, g);
        p.root.quaternion.slerpQuaternions(q2, q, g);
        // the size falls by the same share at every step, so the retreat looks even
        const r = c.r * Math.pow(s.x / c.r, g);
        p.root.scale.set(r, r, r * mix(0.35, 1, g));
      } else {
        p.root.position.copy(v);
        p.root.quaternion.copy(q);
        p.root.scale.copy(s);
      }
      p.root.visible = true;
      paint(p, 1 - easeOut(clamp01(go * 1.5)));

      if (pull > 0) {
        slot(left, i, 0, c.angle).decompose(t.root.position, t.root.quaternion, t.root.scale);
        t.root.visible = true;
        paint(t, 0);
      }
    }

    // a plate landing: once each way
    for (let i = 0; i < PLATES; i++) {
      const on = y > leavesAt(i, l) && plateState(i, y, l).seat >= 1;
      const p = plates[i]!;
      if (on === p.seated) continue;
      p.seated = on;
      if (cut) continue;
      if (on && bar.visible && raw < l.lift.top) {
        kick.v = -1.5;
        const at = right.g.localToWorld(new Vector3(SHOULDER + SLOT * i, 1, 0));
        chalk(at.x, at.y - bar.scale.x * 0.6, at.z + 60, 26, H * 0.4, 30);
      }
      events.onSeat?.(i, on);
    }

    floor.visible = (onFloor && !onWord) || (bar.visible && pull > 0.6);
    renderer.render(scene, camera);
  };

  /* ---------- hands ---------- */
  let held = -1;
  const rayX = (sx: number, z: number) => {
    // the pointer's place along the floor line, undoing the row's turn (near enough for a drag)
    const k = (camZ - z) / camZ;
    return ((sx - W / 2) * k) / Math.cos(onWord ? 0 : YAW);
  };
  const pick = (sx: number, sy: number) => {
    let best = -1,
      bz = -Infinity;
    plates.forEach((p, i) => {
      if (!p.root.visible || !rollers[i]) return;
      v.copy(p.root.position).project(camera);
      const x = ((v.x + 1) / 2) * W,
        yy = ((1 - v.y) / 2) * H;
      const r = (p.root.scale.x * camZ) / (camZ - p.root.position.z);
      if (Math.hypot(sx - x, sy - yy) < r && p.root.position.z > bz) {
        bz = p.root.position.z;
        best = i;
      }
    });
    return best;
  };
  let grabOffset = 0;

  const lost = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', lost);
  recolour();
  size();
  // draw every part once now, so nothing is built or compiled in the middle of a scroll
  bar.visible = dustPoints.visible = true;
  for (const p of [...plates, ...twins]) p.root.visible = true;
  scene.traverse((o) => {
    o.frustumCulled = false;
  });
  renderer.render(scene, camera);
  renderer.clear();
  bar.visible = dustPoints.visible = false;
  for (const p of [...plates, ...twins]) p.root.visible = false;

  return {
    frame,
    layout: (l) => {
      page = l;
      size();
    },
    recolour,
    point: (x, yy) => {
      px = x;
      py = yy;
    },
    pick,
    grab: (i, sx) => {
      held = i;
      const b = rollers[i]!;
      grabOffset = b.x - rayX(sx, laneZ(b.lane, b.r));
      b.grab = b.x;
      dirty = true;
    },
    drag: (sx) => {
      const b = rollers[held];
      if (b) b.grab = rayX(sx, laneZ(b.lane, b.r)) + grabOffset;
    },
    drop: () => {
      const b = rollers[held];
      if (b) b.grab = null;
      held = -1;
    },
    hold: (on) => {
      holding = on;
    },
    get edge() {
      return edge;
    },
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', lost);
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Points) o.geometry.dispose();
      });
      renderer.dispose();
      if (process.env.NODE_ENV !== 'development') renderer.forceContextLoss();
    },
  };
}

import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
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
import { PLATE_KG } from '../story';
import {
  barOffset,
  clamp01,
  coveredAt,
  coveringPlate,
  leavesAt,
  PLATES,
  plateState,
  type PageLayout,
} from './timeline';

/**
 * The website's 3D scene (0a Home): four pairs of calibrated plates and a barbell on one transparent
 * canvas fixed behind the page. World units are CSS px at z = 0, so poses line up with the page's own
 * layout. The page decides what scroll means (timeline.ts); this draws it, and draws only when
 * something moved. Colours come from the tokens.
 */

/** In the page's order: logging, PRs, activity, streak. */
const FILL = ['--accent', '--pr-fill', '--act-fill', '--good'] as const;
const ON = ['--on-accent', '--on-pr', '--on-act', '--on-good'] as const;

export type Stage = {
  /** Draws if anything changed. `y` is the eased scroll. */
  frame: (y: number, dt: number) => void;
  layout: (l: PageLayout) => void;
  recolour: () => void;
  /** The covering plate's edge as a circle in the view, and which plate, while one rolls in or off. */
  readonly edge: { i: number; x: number; y: number; r: number } | null;
  /** Everything is compiled and on the graphics card: the first frame will not hang the page. */
  ready: Promise<void>;
  dispose: () => void;
};

const FOV = 30;
/** Shares of a plate's `seat`: rolled off the screen by OFF, its pair in motion from PAIR on. */
const OFF = 0.6;
const PAIR = 0.3;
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
  word: Mesh;
  body: MeshStandardMaterial;
  letters: MeshStandardMaterial;
  hub: MeshStandardMaterial;
  fill: Color;
  on: Color;
  seated: boolean;
};

export function createStage(
  canvas: HTMLCanvasElement,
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
  // seen straight on, a plate shows the middle of the bar its inner face: one soft light for each
  for (const x of [-1, 1]) {
    const fill = new DirectionalLight(0xfffaf0, 0.95);
    fill.position.set(x, 0.25, 0.5);
    scene.add(fill);
  }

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

  const makePlate = (letters: BufferGeometry, shadow = true): Plate => {
    const body = new MeshStandardMaterial({ roughness: 0.52, metalness: 0, envMap: light });
    const ink = new MeshStandardMaterial({ roughness: 0.45, metalness: 0, envMap: light });
    const hub = new MeshStandardMaterial({ metalness: 1, roughness: 0.3, envMap: light });
    const root = new Group();
    const word = new Mesh(letters, ink);
    for (const m of [new Mesh(gBody, body), new Mesh(gHub, hub), word]) {
      m.castShadow = m.receiveShadow = shadow;
      // by default the back casts, and a thin plate then shades its own face
      m.material.shadowSide = FrontSide;
      root.add(m);
    }
    root.visible = false;
    scene.add(root);
    return {
      root,
      word,
      body,
      letters: ink,
      hub,
      fill: new Color(),
      on: new Color(),
      seated: false,
    };
  };
  const gLetters = PLATE_KG.map(plateLetters);
  /** Four on the bar's right end, and the same four on its left. */
  const plates = gLetters.map((g) => makePlate(g));
  const twins = gLetters.map((g) => makePlate(g));
  /** The one that covers the screen: in front of the bar, so it never touches it or shades it. */
  const big = makePlate(gLetters[0]!, false);

  const bar = new Group();
  const gShaft = shaft();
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
    return { g, s, c };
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
  const paint = (p: Plate, flat: number, i = -1) => {
    if (i >= 0) {
      p.fill.copy(plates[i]!.fill);
      p.on.copy(plates[i]!.on);
      p.word.geometry = gLetters[i]!;
    }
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
    // high and central: both ends of the bar are lit and shaded alike, the shadow under each plate
    sun.position.set(0, H * 1.5, camZ * 0.34);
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
    dirty = true;
  };

  /* ---------- poses ---------- */
  const q = new Quaternion(),
    v = new Vector3(),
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

  /** The covering plate rolled to centre x; it has also turned a little with the section's scroll. */
  const showCover = (i: number, x: number, turnedPx: number) => {
    const c = cover();
    big.root.position.copy(world(x, c.cy, -c.r * HALF * 0.35));
    big.root.scale.set(c.r, c.r, c.r * 0.35);
    big.root.quaternion.setFromAxisAngle(Z, (c.cx - x - turnedPx) / c.r + 0.5);
    big.root.visible = true;
    paint(big, 1, i);
    return { i, x, y: c.cy, r: c.r };
  };

  /** The bar's own measures, in plate radii: shorter on a narrow screen, so the plates stay big. */
  let half = SHAFT_HALF,
    short = 1,
    radius = 1;
  /** Room for plate i on a sleeve, from its inner end. */
  const seatAt = (i: number) => SHOULDER * short + SLOT * (i + 0.5);

  /**
   * The bar seen straight on, level, in the middle of the screen, `up` px above its place as it
   * scrolls away. The floor is exactly one plate radius under it: every plate stands on it.
   */
  const placeBar = (up: number) => {
    const z = -H * 0.75;
    const k = (camZ - z) / camZ;
    const wide = clamp01((W / H - 0.5) / 0.8);
    half = mix(1.15, 2.3, wide);
    short = mix(0.7, 1, wide);
    const tip = half + SLEEVE * short;
    radius = Math.min(H * 0.17, (W * mix(0.92, 0.84, wide)) / (2 * tip));
    bar.scale.setScalar(radius * k);
    bar.position.copy(world(W / 2, H * 0.67 - up, z));
    shaftMesh.scale.x = half / SHAFT_HALF;
    for (const [e, dir] of [
      [right, 1],
      [left, -1],
    ] as const) {
      e.g.position.x = half * dir;
      e.s.scale.x = short;
    }
    floor.position.set(0, bar.position.y - radius * k, z);
    bar.updateMatrixWorld(true);
  };

  /** Plate i on an end of the bar, `out` from its seat along the sleeve. */
  const hang = (p: Plate, e: typeof right, i: number, out: number) => {
    m.makeRotationAxis(Y, Math.PI / 2);
    m.setPosition(seatAt(i) + out, 0, 0);
    m.premultiply(e.g.matrixWorld).decompose(v, q, s);
    p.root.position.copy(v);
    p.root.quaternion.copy(q);
    p.root.scale.copy(s);
    p.root.visible = true;
    paint(p, 0);
  };

  /* ---------- a frame ---------- */
  let last = '';
  let lastY = 0;
  const frame = (y: number, dt: number) => {
    if (!page) return;
    const l = page;
    const cut = Math.abs(y - lastY) > H * 0.5; // a jump, not a scroll
    lastY = y;

    stepDust(dt);

    const key = y.toFixed(1);
    if (key === last && !dirty) return;
    last = key;
    dirty = false;

    const covering = coveringPlate(y, l);
    edge = null;
    const up = barOffset(y, l);
    bar.visible = floor.visible = up !== null;
    if (up !== null) placeBar(up);

    big.root.visible = false;
    for (const e of [right, left]) e.c.visible = false;
    for (let i = 0; i < PLATES; i++) {
      const pair = [plates[i]!, twins[i]!] as const;
      for (const p of pair) p.root.visible = false;
      const st = plateState(i, y, l);
      if (st.enter <= 0) continue;
      const c = cover();
      if (st.seat < OFF && (st.enter < 1 || covering === i || st.seat > 0)) {
        // one roll from left to right: in over the page, still while its section scrolls by, and
        // off the other side, uncovering the bar
        const x =
          st.seat > 0 ? mix(c.cx, W + c.r * 1.02, st.seat / OFF) : mix(-c.r * 1.02, c.cx, st.enter);
        const read = Math.min(y, leavesAt(i, l)) - coveredAt(i, l);
        const at = showCover(i, x, Math.max(0, read) * 0.55);
        if (st.enter < 1 || st.seat > 0) edge = at;
      }
      if (!bar.visible || st.seat <= 0) continue;

      // the pair slides in from both sides of the screen, along the bar, and comes to rest on it
      const t = clamp01((st.seat - PAIR) / (1 - PAIR));
      const far = W / 2 / radius - half - seatAt(0) + 0.6;
      const out = far * Math.pow(1 - t, 2.4);
      hang(pair[0], right, i, out);
      hang(pair[1], left, i, out);
      // the clamps go on last, behind the last plates
      if (i === PLATES - 1)
        for (const e of [right, left]) {
          e.c.visible = true;
          e.c.position.x = seatAt(PLATES - 0.5) + 0.004 + out * 1.25;
        }
    }

    // a pair landing: a breath of chalk, once each way
    for (let i = 0; i < PLATES; i++) {
      const on = y > leavesAt(i, l) && plateState(i, y, l).seat >= 1;
      const p = plates[i]!;
      if (on === p.seated) continue;
      p.seated = on;
      if (cut || !on || !bar.visible) continue;
      for (const e of [right, left]) {
        const at = e.g.localToWorld(v.set(seatAt(i), 0.4, 0));
        chalk(at.x, at.y, at.z + 60, 14, H * 0.3, 30);
      }
    }

    renderer.render(scene, camera);
  };

  const lost = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', lost);
  recolour();
  size();
  // build and draw every part once before the page shows it, so nothing is compiled in the middle
  // of a scroll; the compiling itself runs beside the page where the browser can do that
  const show = (on: boolean) => {
    bar.visible = dustPoints.visible = on;
    for (const p of [...plates, ...twins, big]) p.root.visible = on;
  };
  scene.traverse((o) => {
    o.frustumCulled = false;
  });
  show(true);
  const ready = renderer.compileAsync(scene, camera).then(() => {
    renderer.render(scene, camera);
    renderer.clear();
    show(false);
  });
  const destroy = () => {
    scene.traverse((o) => {
      if (o instanceof Mesh || o instanceof Points) o.geometry.dispose();
    });
    renderer.dispose();
    if (process.env.NODE_ENV !== 'development') renderer.forceContextLoss();
  };

  return {
    ready,
    frame,
    layout: (l) => {
      page = l;
      dirty = true;
      // a new drawing buffer is a dropped frame: only when the window changed, not when a card grew
      if (canvas.clientWidth !== W || canvas.clientHeight !== H) size();
    },
    recolour,
    get edge() {
      return edge;
    },
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', lost);
      // not under a compile that is still running
      ready.then(destroy, destroy);
    },
  };
}

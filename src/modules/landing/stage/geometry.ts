import {
  BufferGeometry,
  CylinderGeometry,
  DataTexture,
  ExtrudeGeometry,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  ShapePath,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLYPHS } from './glyphs';

/**
 * The barbell's parts, built in code. Everything is in plate radii (a 450 mm plate is 2 across),
 * and a plate's axis is z with its lettered face toward +z.
 */

/** Half the thickness of a plate. */
export const HALF = 0.092;
/** The face the letters stand on. */
const FACE = 0.05;
const HUB = 0.27;

export const SHAFT_HALF = 2.91;
export const SLEEVE = 1.84;
export const SHOULDER = 0.13;
/** Room one plate takes on the sleeve. */
export const SLOT = HALF * 2 + 0.012;

type P = readonly [r: number, z: number];

/** Adds a point close to each corner, so the lathe's averaged normals stay flat between them. */
function crisp(points: readonly P[], e = 0.004): Vector2[] {
  const out: Vector2[] = [];
  points.forEach((p, i) => {
    const near = (q: P | undefined) => {
      if (!q) return;
      const dx = q[0] - p[0],
        dy = q[1] - p[1],
        len = Math.hypot(dx, dy);
      if (len > e * 3) out.push(new Vector2(p[0] + (dx / len) * e, p[1] + (dy / len) * e));
    };
    near(points[i - 1]);
    out.push(new Vector2(p[0], p[1]));
    near(points[i + 1]);
  });
  return out;
}

const mirrored = (half: readonly P[]): P[] => [
  ...half,
  ...[...half].reverse().map(([r, z]) => [r, -z] as const),
];

const turned = (profile: readonly P[], segments: number) =>
  // the lathe turns around y; +90° about x points that axis at z. It faces out when the profile
  // climbs, and these profiles start on the front face: turned round, or the plate is inside out
  new LatheGeometry(crisp(profile).reverse(), segments).rotateX(Math.PI / 2);

export function plateBody(segments: number): BufferGeometry {
  return turned(
    mirrored([
      [HUB, FACE],
      [0.755, FACE],
      [0.765, FACE + 0.014],
      [0.79, FACE + 0.014],
      [0.8, FACE],
      [0.835, FACE],
      [0.865, HALF],
      [0.968, HALF],
      [0.992, HALF - 0.018],
      [1, HALF - 0.045],
    ]),
    segments,
  );
}

export function plateHub(segments: number): BufferGeometry {
  const disc = turned(
    mirrored([
      [0.112, FACE + 0.002],
      [0.122, FACE + 0.026],
      [0.165, FACE + 0.026],
      [0.172, FACE + 0.012],
      [0.235, FACE + 0.012],
      [0.242, FACE + 0.03],
      [0.266, FACE + 0.03],
      [HUB + 0.004, FACE],
    ]),
    segments,
  );
  const bore = turned(
    [
      [0.112, -FACE - 0.002],
      [0.112, FACE + 0.002],
    ],
    segments,
  );
  const bolts = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    return new CylinderGeometry(0.013, 0.013, 0.012, 20)
      .rotateX(Math.PI / 2)
      .translate(Math.cos(a) * 0.204, Math.sin(a) * 0.204, FACE + 0.018);
  });
  return mergeGeometries([disc, bore, ...bolts])!;
}

/** Letters extruded flat, then bent around the plate. `inward` reads upright at the bottom. */
function arcText(text: string, height: number, radius: number, inward: boolean): BufferGeometry {
  const gap = 0.05;
  const widths = [...text].map((c) => (c === ' ' ? 0.22 : GLYPHS[c]!.w + gap));
  const total = widths.reduce((a, b) => a + b, -gap) * height;
  const mid = inward ? radius - height / 2 : radius + height / 2;
  let x = -total / 2;
  const parts: BufferGeometry[] = [];
  [...text].forEach((c, i) => {
    if (c !== ' ') {
      const path = new ShapePath();
      const t = GLYPHS[c]!.d.split(' ');
      for (let k = 0; k < t.length;) {
        const op = t[k++];
        const num = () => Number(t[k++]) * height;
        if (op === 'M') path.moveTo(num(), num());
        else if (op === 'L') path.lineTo(num(), num());
        else if (op === 'Q') path.quadraticCurveTo(num(), num(), num(), num());
      }
      const g = new ExtrudeGeometry(path.toShapes(), {
        depth: 0.016,
        curveSegments: 4,
        bevelEnabled: true,
        bevelThickness: 0.007,
        bevelSize: 0.004,
        bevelOffset: -0.004,
        bevelSegments: 1,
      });
      const pos = g.attributes.position!;
      for (let v = 0; v < pos.count; v++) {
        const along = (x + pos.getX(v)) / mid;
        const rho = inward ? radius - pos.getY(v) : radius + pos.getY(v);
        const a = inward ? -Math.PI / 2 + along : Math.PI / 2 - along;
        pos.setXYZ(v, Math.cos(a) * rho, Math.sin(a) * rho, FACE - 0.002 + pos.getZ(v));
      }
      g.computeVertexNormals();
      parts.push(g);
    }
    x += widths[i]! * height;
  });
  return mergeGeometries(parts)!;
}

/** "25 KG" along the bottom, TRACKR along the top. */
export const plateLetters = (kg: number) =>
  mergeGeometries([arcText(`${kg} KG`, 0.34, 0.715, true), arcText('TRACKR', 0.2, 0.47, false)])!;

/** The bar between the sleeves, along x; enough rings to bend. */
export const shaft = () =>
  new CylinderGeometry(0.062, 0.062, SHAFT_HALF * 2, 28, 64).rotateZ(Math.PI / 2);

/** One end of the bar: shoulder, sleeve and cap. Its inner end is x = 0, pointing to +x. */
export const sleeve = () =>
  new LatheGeometry(
    crisp([
      [0.062, -0.02],
      [0.15, -0.02],
      [0.165, 0],
      [0.165, SHOULDER - 0.02],
      [0.15, SHOULDER],
      [0.108, SHOULDER],
      [0.108, 0.98],
      [0.1, 0.985],
      [0.1, 0.995],
      [0.108, 1],
      [0.108, SLEEVE - 0.03],
      [0.09, SLEEVE],
      [0.06, SLEEVE],
      [0.05, SLEEVE - 0.02],
      [0.0001, SLEEVE - 0.02],
    ]),
    48,
  ).rotateZ(-Math.PI / 2);

/** The clamp that holds the plates on. Along x, inner face at x = 0. */
export function clamp(): BufferGeometry {
  const ring = new LatheGeometry(
    crisp([
      [0.112, 0],
      [0.2, 0],
      [0.215, 0.015],
      [0.215, 0.15],
      [0.2, 0.165],
      [0.112, 0.165],
    ]),
    48,
  ).rotateZ(-Math.PI / 2);
  const lever = new CylinderGeometry(0.022, 0.022, 0.3, 14)
    .rotateX(Math.PI / 2 - 0.5)
    .translate(0.08, 0.24, 0.1);
  const knob = new CylinderGeometry(0.034, 0.034, 0.07, 16).translate(0.08, 0.215, 0);
  return mergeGeometries([ring, lever, knob])!;
}

/** A tiling normal map of diamond knurling. */
export function knurl(): DataTexture {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  const height = (x: number, y: number) => {
    const a = Math.abs((((x + y) / n) % 1) - 0.5),
      b = Math.abs((((x - y + n) / n) % 1) - 0.5);
    return Math.min(a, b) * 2;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = height((x + 1) % n, y) - height((x + n - 1) % n, y),
        dy = height(x, (y + 1) % n) - height(x, (y + n - 1) % n);
      const nx = -dx * 5,
        ny = -dy * 5,
        l = Math.hypot(nx, ny, 1);
      const i = (y * n + x) * 4;
      data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.repeat.set(10, 160);
  t.needsUpdate = true;
  return t;
}

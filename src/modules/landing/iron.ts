/**
 * The halftone barbell (0a Home): a raymarched barbell drawn as dots, plates sliding on with
 * progress 0..1. WebGL in two passes (one texel per halftone cell, then the antialiased dots);
 * a 2D canvas fallback does the same on the CPU. Colours are read from the tokens on each draw,
 * so a theme change shows on the next frame. Decoration only: the canvas is aria-hidden.
 */

export type IronFrame = { cx: number; cy: number; scale: number; yaw?: number; pitch?: number };
export type IronOptions = {
  /** Plates after the first that slide on (3: yellow, red, blue, green). */
  plates: number;
  /** How full this week's outline plate is (0..1). */
  fill: number;
  /** Halftone cell in CSS px; default by width. */
  cell?: number;
  frame: (w: number, h: number) => IronFrame;
  /** Force the 2D path (tests, `?gl=0`). */
  noGL?: boolean;
};
export type Iron = {
  draw: () => void;
  size: () => void;
  set p(v: number);
  set sway(v: number);
  readonly mode: 'webgl' | '2d';
  dispose: () => void;
};

/** From the collar out, as the page loads them. */
const PLATE_VARS = ['--accent', '--pr-fill', '--act-fill', '--good', '--accent'];
const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const colour = (n: string) => {
  const v = cssVar(n);
  return /^#[0-9a-f]{6}$/i.test(v) ? hex(v) : ([171, 165, 155] as [number, number, number]);
};
/** The plate and bar colours, read once per theme (a style read every frame costs a recalculation). */
let palette: {
  theme: string;
  plates: [number, number, number][];
  ink: [number, number, number];
} | null = null;
const colours = () => {
  const theme = document.documentElement.dataset.theme ?? '';
  if (!palette || palette.theme !== theme)
    palette = { theme, plates: PLATE_VARS.map(colour), ink: colour('--muted') };
  return palette;
};

// The scene in world space, bar along x (same numbers in the shader below).
const R = 0.92,
  T = 0.055,
  SEAT = 0.98,
  GAP = 0.125,
  END = 2.2;
const cyl = (px: number, py: number, pz: number, r: number, h: number) => {
  const dx = Math.hypot(py, pz) - r,
    dy = Math.abs(px) - h;
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
};

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS1 = `precision highp float;
uniform vec2 uGrid;uniform float uCell,uScale,uYaw,uPitch,uFill;uniform vec2 uC;uniform float uS[5];
const float R=.92,T=.055,SEAT=.98,GAP=.125,END=2.2;
float cyl(vec3 p,float r,float h){float dx=length(p.yz)-r,dy=abs(p.x)-h;return min(max(dx,dy),0.)+length(max(vec2(dx,dy),0.));}
vec2 scene(vec3 p){float d=cyl(p,.045,2.35),id=9.;vec3 a=vec3(abs(p.x),p.y,p.z);
 d=min(d,cyl(a-vec3(1.55,0.,0.),.085,.62));d=min(d,cyl(a-vec3(.86,0.,0.),.15,.045));
 for(int i=0;i<5;i++){float s=uS[i];if(s<=0.)continue;float fi=float(i);
  float px=SEAT+fi*GAP+(1.-s)*(END-SEAT-fi*GAP+.6);float r=i<4?R-fi*.03:R;float pd=cyl(a-vec3(px,0.,0.),r,T);
  if(i==4){float solid=max(pd,p.y-(-r+2.*r*uFill));float ring=max(pd,-(length(p.yz)-(r-.05)));pd=min(solid,ring);}
  if(pd<d){d=pd;id=fi;}}
 return vec2(d,id);}
vec3 toW(vec3 c){float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPitch),sp=sin(uPitch);float y1=c.y*cp-c.z*sp,z1=c.y*sp+c.z*cp;return vec3(c.x*cy+z1*sy,y1,-c.x*sy+z1*cy);}
void main(){vec2 cc=vec2(gl_FragCoord.x,uGrid.y-gl_FragCoord.y)*uCell;float u=(cc.x-uC.x)/uScale,v=-(cc.y-uC.y)/uScale;
 gl_FragColor=vec4(0.);if(abs(v)>1.6||abs(u)>3.2)return;
 vec3 ro=toW(vec3(u,v,-4.)),rd=toW(vec3(0.,0.,1.));float t=0.;bool hit=false;
 for(int k=0;k<64;k++){float d=scene(ro+rd*t).x;if(d<.004){hit=true;break;}t+=d;if(t>8.)break;}
 if(!hit)return;vec3 q=ro+rd*t;float id=scene(q).y;const vec2 e=vec2(.01,0.);
 vec3 n=normalize(vec3(scene(q+e.xyy).x-scene(q-e.xyy).x,scene(q+e.yxy).x-scene(q-e.yxy).x,scene(q+e.yyx).x-scene(q-e.yyx).x));
 float sh=.34+.66*max(0.,dot(n,normalize(toW(vec3(-.45,.75,-.5)))));float al=1.;
 for(int i=0;i<5;i++){if(float(i)==id)al=min(1.,uS[i]*1.4);}
 gl_FragColor=vec4(id/10.,sh,al,1.);}`;
const FS2 = `precision highp float;
uniform sampler2D uT;uniform vec2 uGrid;uniform float uCell,uDpr,uHpx;uniform vec3 uK0,uK1,uK2,uK3,uK4,uInk;
void main(){vec2 p=vec2(gl_FragCoord.x,uHpx-gl_FragCoord.y)/uDpr;vec2 ci=floor(p/uCell);
 vec4 t=texture2D(uT,vec2((ci.x+.5)/uGrid.x,1.-(ci.y+.5)/uGrid.y));if(t.a<.5)discard;
 float id=floor(t.r*10.+.5),rad=uCell*.5*pow(t.g,.7)*.98;if(rad<.6)discard;
 float cov=clamp((rad-length(p-(ci+.5)*uCell))*uDpr+.5,0.,1.);if(cov<=0.)discard;
 vec3 c=id>8.5?uInk:id<.5?uK0:id<1.5?uK1:id<2.5?uK2:id<3.5?uK3:uK4;gl_FragColor=vec4(c,1.)*t.b*cov;}`;

export function createIron(first: HTMLCanvasElement, o: IronOptions): Iron {
  let canvas = first;
  let W = 0,
    H = 0,
    dpr = 1,
    cell = 10,
    cols = 0,
    rows = 0,
    scale = 1,
    cx = 0,
    cy = 0,
    yaw = -0.62,
    pitch = 0.32;
  let prog = 0,
    sway = 0;
  let slide = [0, 0, 0, 0, 0];
  let ctx: CanvasRenderingContext2D | null = null;

  const computeSlide = () => {
    const per = 0.7 / Math.max(1, o.plates);
    slide = [0, 1, 2, 3, 4].map((i) => {
      if (i >= o.plates + 1) return 0;
      const v = Math.max(0, Math.min(1, (prog - 0.04 - i * per) / (per * 0.9)));
      return 1 - Math.pow(1 - v, 3);
    });
  };

  const sceneD = (x: number, y: number, z: number): [number, number] => {
    let d = cyl(x, y, z, 0.045, 2.35),
      id = 9;
    const ax = Math.abs(x);
    let e = cyl(ax - 1.55, y, z, 0.085, 0.62);
    if (e < d) d = e;
    e = cyl(ax - 0.86, y, z, 0.15, 0.045);
    if (e < d) d = e;
    for (let i = 0; i < 5; i++) {
      const s = slide[i];
      if (s <= 0) continue;
      const px = SEAT + i * GAP + (1 - s) * (END - SEAT - i * GAP + 0.6);
      const r = i < 4 ? R - i * 0.03 : R;
      let pd = cyl(ax - px, y, z, r, T);
      if (i === 4) {
        const solid = Math.max(pd, y - (-r + 2 * r * o.fill));
        const ring = Math.max(pd, -(Math.hypot(y, z) - (r - 0.05)));
        pd = Math.min(solid, ring);
      }
      if (pd < d) {
        d = pd;
        id = i;
      }
    }
    return [d, id];
  };

  const draw2D = () => {
    if (!W) return;
    if (!ctx) {
      ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.clearRect(0, 0, W, H);
    computeSlide();
    const { plates, ink } = colours();
    const yw = yaw + sway;
    const cyw = Math.cos(yw),
      syw = Math.sin(yw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const toW = (u: number, v: number, w: number): [number, number, number] => {
      const y1 = v * cp - w * sp,
        z1 = v * sp + w * cp;
      return [u * cyw + z1 * syw, y1, -u * syw + z1 * cyw];
    };
    const dir = toW(0, 0, 1);
    const l0 = toW(-0.45, 0.75, -0.5),
      ln = Math.hypot(...l0),
      L = l0.map((c) => c / ln);
    const d = (x: number, y: number, z: number) => sceneD(x, y, z)[0];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const u = ((i + 0.5) * cell - cx) / scale,
          v = -((j + 0.5) * cell - cy) / scale;
        if (Math.abs(v) > 1.6 || Math.abs(u) > 3.2) continue;
        let [x, y, z] = toW(u, v, -4);
        let t = 0,
          hit = false;
        for (let k = 0; k < 56; k++) {
          const dd = d(x + dir[0] * t, y + dir[1] * t, z + dir[2] * t);
          if (dd < 0.004) {
            hit = true;
            break;
          }
          t += dd;
          if (t > 8) break;
        }
        if (!hit) continue;
        x += dir[0] * t;
        y += dir[1] * t;
        z += dir[2] * t;
        const id = sceneD(x, y, z)[1],
          ep = 0.01;
        const nx = d(x + ep, y, z) - d(x - ep, y, z),
          ny = d(x, y + ep, z) - d(x, y - ep, z),
          nz = d(x, y, z + ep) - d(x, y, z - ep);
        const nl = Math.hypot(nx, ny, nz) || 1;
        const sh = 0.34 + 0.66 * Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl);
        const c = id === 9 ? ink : plates[id];
        const a = id === 9 ? 1 : Math.min(1, slide[id] * 1.4);
        const rad = cell * 0.5 * Math.pow(sh, 0.7) * 0.98;
        if (rad < 0.6) continue;
        ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
        ctx.beginPath();
        ctx.arc((i + 0.5) * cell, (j + 0.5) * cell, rad, 0, 6.2832);
        ctx.fill();
      }
    }
  };

  // GPU path
  let gl: WebGLRenderingContext | null = null;
  let P1: WebGLProgram | null = null,
    P2: WebGLProgram | null = null,
    tex: WebGLTexture | null = null,
    fbo: WebGLFramebuffer | null = null;
  let gw = 0,
    gh = 0;
  let U1: Record<string, WebGLUniformLocation | null> = {},
    U2: Record<string, WebGLUniformLocation | null> = {};
  const program = (g: WebGLRenderingContext, fs: string) => {
    const mk = (type: number, src: string) => {
      const sh = g.createShader(type)!;
      g.shaderSource(sh, src);
      g.compileShader(sh);
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS))
        throw new Error(g.getShaderInfoLog(sh) ?? 'shader');
      return sh;
    };
    const pr = g.createProgram()!;
    g.attachShader(pr, mk(g.VERTEX_SHADER, VS));
    g.attachShader(pr, mk(g.FRAGMENT_SHADER, fs));
    g.bindAttribLocation(pr, 0, 'p');
    g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS))
      throw new Error(g.getProgramInfoLog(pr) ?? 'link');
    return pr;
  };
  const uni = (g: WebGLRenderingContext, pr: WebGLProgram, names: string[]) =>
    Object.fromEntries(names.map((n) => [n, g.getUniformLocation(pr, n)]));
  try {
    if (!o.noGL)
      gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (gl) {
      P1 = program(gl, FS1);
      P2 = program(gl, FS2);
      U1 = uni(gl, P1, ['uGrid', 'uCell', 'uScale', 'uYaw', 'uPitch', 'uFill', 'uC', 'uS']);
      U2 = uni(gl, P2, [
        'uT',
        'uGrid',
        'uCell',
        'uDpr',
        'uHpx',
        'uK0',
        'uK1',
        'uK2',
        'uK3',
        'uK4',
        'uInk',
      ]);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tex = gl.createTexture();
      fbo = gl.createFramebuffer();
    }
  } catch {
    gl = null;
  }
  // A canvas that has had a WebGL context cannot give a 2D one: carry on in 2D on a fresh copy.
  const toTwoD = () => {
    gl = null;
    canvas.removeEventListener('webglcontextlost', toTwoD);
    const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    canvas = fresh;
    ctx = null;
    size();
    draw2D();
  };
  if (gl) canvas.addEventListener('webglcontextlost', toTwoD);
  else if (!o.noGL && canvas.getContext('2d') == null) queueMicrotask(toTwoD);
  const rgb = (c: [number, number, number]) => c.map((v) => v / 255);

  const drawGL = (g: WebGLRenderingContext) => {
    if (!W) return;
    if (gw !== cols || gh !== rows) {
      gw = cols;
      gh = rows;
      g.bindTexture(g.TEXTURE_2D, tex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, gw, gh, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.bindFramebuffer(g.FRAMEBUFFER, fbo);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    }
    computeSlide();
    g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.viewport(0, 0, gw, gh);
    g.useProgram(P1);
    g.uniform2f(U1.uGrid, gw, gh);
    g.uniform1f(U1.uCell, cell);
    g.uniform1f(U1.uScale, scale);
    g.uniform1f(U1.uYaw, yaw + sway);
    g.uniform1f(U1.uPitch, pitch);
    g.uniform1f(U1.uFill, o.fill);
    g.uniform2f(U1.uC, cx, cy);
    g.uniform1fv(U1.uS, slide);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, canvas.width, canvas.height);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.useProgram(P2);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex);
    g.uniform1i(U2.uT, 0);
    g.uniform2f(U2.uGrid, gw, gh);
    g.uniform1f(U2.uCell, cell);
    g.uniform1f(U2.uDpr, dpr);
    g.uniform1f(U2.uHpx, canvas.height);
    const pal = colours();
    ['uK0', 'uK1', 'uK2', 'uK3', 'uK4'].forEach((k, i) => g.uniform3fv(U2[k], rgb(pal.plates[i])));
    g.uniform3fv(U2.uInk, rgb(pal.ink));
    g.drawArrays(g.TRIANGLES, 0, 3);
  };

  const size = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = o.cell ?? (W < 600 ? 7 : W < 1100 ? 9 : 10);
    cols = Math.ceil(W / cell);
    rows = Math.ceil(H / cell);
    const f = o.frame(W, H);
    cx = f.cx;
    cy = f.cy;
    scale = f.scale;
    if (f.yaw != null) yaw = f.yaw;
    if (f.pitch != null) pitch = f.pitch;
  };
  const draw = () => {
    if (gl?.isContextLost()) return toTwoD();
    if (gl) drawGL(gl);
    else draw2D();
  };
  size();

  return {
    draw,
    size,
    set p(v: number) {
      prog = v;
    },
    set sway(v: number) {
      sway = v;
    },
    get mode() {
      return gl ? 'webgl' : '2d';
    },
    // Free the context when the page goes (Chrome keeps about 16). Not in development, where React
    // runs the effect twice on the same canvas and a lost context could not draw again.
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', toTwoD);
      if (process.env.NODE_ENV !== 'development')
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

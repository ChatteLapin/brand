// 紙に光をあてる描画 (トップの絵)。
//
// ロゴの水彩画の明るさを高さとみなし、光の向きから陰影を付ける。絵のまわりの紙は計算で描く。
// 外部のライブラリは使わない。光が止まれば描くのも止める (動いている間だけ requestAnimationFrame)。
// WebGL が使えないときは何もせず、元の <img> がそのまま見える。
import { currentLight, type Light } from './light';

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 uRes; uniform vec3 uRect; uniform vec3 uLight; uniform vec3 uAmb; uniform vec3 uKey;
uniform vec3 uPage; uniform float uReach; uniform float uNight; uniform float uPx; uniform sampler2D uTex;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float grain(vec2 p){return noise(p*vec2(.07,.11))*.9+noise(p*vec2(.21,.16)+7.)*.5+noise(p*.5)*.22;}
float mask(vec2 u){vec2 a=smoothstep(vec2(0.),vec2(.05),u)*smoothstep(vec2(0.),vec2(.035),1.-u);return a.x*a.y;}
float lum(vec2 u){return dot(texture2D(uTex,clamp(u,0.,1.)).rgb,vec3(.3,.59,.11));}
float blend(vec2 u){vec2 a=smoothstep(vec2(0.),vec2(.17),u)*smoothstep(vec2(0.),vec2(.17),1.-u);
return mask(u)*max(a.x*a.y,1.-smoothstep(.66,.80,lum(u)));}
float height(vec2 p){vec2 u=(p-uRect.xy)/uRect.z;float m=blend(u);return grain(p)*mix(1.,.35,m)+(lum(u)-.835)*m*5.5;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx;
 vec2 u=(p-uRect.xy)/uRect.z; float m=blend(u);
 vec3 tex=texture2D(uTex,clamp(u,0.,1.)).rgb;
 vec3 base=mix(vec3(0.900,0.874,0.822)+(noise(p*.004)-.5)*.02,tex,m);
 float e=1.1; float h=height(p);
 vec3 n=normalize(vec3(h-height(p+vec2(e,0.)),h-height(p+vec2(0.,e)),1.9));
 vec3 d=vec3(uLight.xy-p,uLight.z); float len=length(d);
 float att=1./(1.+pow(len/uReach,2.)*1.4);
 float dif=max(dot(n,d/len),0.);
 att*=mix(1.,mix(1.,.08,smoothstep(.36,.6,distance(u,vec2(.5)))),uNight); // 夜の光は絵の外へ出さない (文字が読めなくなるため)
 vec3 c=base*(uAmb*(1.+uNight*1.5*(1.-smoothstep(.45,.8,distance(u,vec2(.5)))))+uKey*att*dif);
 float ey=max(1.-smoothstep(.02,.045,distance(u,vec2(.714,.415))),1.-smoothstep(.016,.036,distance(u,vec2(.858,.433))));
 float g=ey*smoothstep(.12,.34,tex.g-tex.b);
 c+=vec3(.78,.86,.22)*g*uNight*(.25+.5*att);
 c=mix(c,uPage,smoothstep(uRes.y*.80,uRes.y*.995,p.y));
 gl_FragColor=vec4(c,1.);
}`;

interface Setting {
  amb: number[]; // まわりの明るさ
  key: number[]; // 光の色
  pos: [number, number]; // 光の置き場所 (画面の幅と高さに対する割合)
  z: number; // 光の高さ。低いほど影が長い
  reach: number; // 光の届く距離 (px)
}

const SETTINGS: Record<Light, Setting> = {
  morning: { amb: [0.64, 0.67, 0.71], key: [0.56, 0.49, 0.38], pos: [0.04, 0.14], z: 280, reach: 1900 },
  noon: { amb: [0.7, 0.7, 0.7], key: [0.42, 0.41, 0.37], pos: [0.55, -0.45], z: 700, reach: 2800 },
  evening: { amb: [0.7, 0.61, 0.59], key: [0.74, 0.5, 0.28], pos: [1.02, 0.5], z: 280, reach: 1700 },
  night: { amb: [0.1, 0.135, 0.18], key: [1.35, 1.02, 0.62], pos: [0, 0], z: 190, reach: 380 },
};

const UNIFORMS = ['uRes', 'uRect', 'uLight', 'uAmb', 'uKey', 'uPage', 'uReach', 'uNight', 'uPx', 'uTex'] as const;

/** CSS の --paper (#rrggbb) を 0〜1 の 3 つの数にする。紙の下の端をページの地の色へなじませるため */
function pageColor(): number[] {
  const hex = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function start(hero: HTMLElement, canvas: HTMLCanvasElement, art: HTMLImageElement) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return;

  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

  const u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<
    (typeof UNIFORMS)[number],
    WebGLUniformLocation | null
  >;

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let aim: [number, number] | null = null;
  let cur: number[] | null = null;
  let raf = 0;
  let resized = true;
  let scale = 1;
  let lost = false;
  let page = pageColor();

  const wake = () => {
    if (!raf && !lost) raf = requestAnimationFrame(frame);
  };

  function frame() {
    raf = 0;
    const w = hero.offsetWidth;
    const h = hero.offsetHeight;
    if (!w || !h || lost) return;
    if (resized) {
      scale = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      gl!.viewport(0, 0, canvas.width, canvas.height);
      resized = false;
    }
    const heroBox = hero.getBoundingClientRect();
    const artBox = art.getBoundingClientRect();
    const x = artBox.left - heroBox.left;
    const y = artBox.top - heroBox.top;
    const size = artBox.width;

    const light = currentLight();
    const s = SETTINGS[light];
    // 夜のランプは、いつも絵の顔の近くに置く
    const rest = light === 'night' ? [x + size * 0.72, y + size * 0.2] : [s.pos[0] * w, s.pos[1] * h];
    // 夜は文字が明るい色なので、 ランプが文字の下まで来ると読めなくなる。 絵の上だけを動かす
    const pos = !aim
      ? rest
      : light === 'night'
        ? [Math.max(x, Math.min(x + size * 0.72, aim[0])), Math.max(y, Math.min(y + size * 0.6, aim[1]))]
        : aim;
    const want = [...pos, s.z, ...s.amb, ...s.key, ...page, s.reach, light === 'night' ? 1 : 0];

    const ease = !cur || still.matches ? 1 : 0.09;
    const from = cur ?? want;
    let rest2go = 0;
    const c = (cur = want.map((v, i) => {
      const n = from[i] + (v - from[i]) * ease;
      rest2go = Math.max(rest2go, Math.abs(v - n) / Math.max(1, Math.abs(v)));
      return n;
    }));

    gl!.uniform2f(u.uRes, w, h);
    gl!.uniform1f(u.uPx, scale);
    gl!.uniform3f(u.uRect, x, y, size);
    gl!.uniform3f(u.uLight, c[0], c[1], c[2]);
    gl!.uniform3f(u.uAmb, c[3], c[4], c[5]);
    gl!.uniform3f(u.uKey, c[6], c[7], c[8]);
    gl!.uniform3f(u.uPage, c[9], c[10], c[11]);
    gl!.uniform1f(u.uReach, c[12]);
    gl!.uniform1f(u.uNight, c[13]);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (rest2go > 0.002) wake();
  }

  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    aim = [e.clientX - r.left, e.clientY - r.top];
    wake();
  });
  hero.addEventListener('pointerleave', () => {
    aim = null;
    wake();
  });
  document.addEventListener('lightchange', () => {
    aim = null;
    page = pageColor();
    wake();
  });
  new ResizeObserver(() => {
    resized = true;
    wake();
  }).observe(hero);
  // 描画の場所を端末に取り上げられたら、元の絵に戻す
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    hero.classList.remove('is-lit');
  });

  frame();
  hero.classList.add('is-lit');
}

const hero = document.querySelector<HTMLElement>('[data-paper]');
const canvas = hero?.querySelector('canvas');
const art = hero?.querySelector<HTMLImageElement>('img[data-art]');
if (hero && canvas && art) {
  art
    .decode()
    .then(() => start(hero, canvas, art))
    .catch(() => {
      /* 元の絵が見えたままになる */
    });
}

// 金貨は、ポインターの向きに少し傾く
const coin = document.querySelector<HTMLElement>('[data-coin]');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
if (coin) {
  const area = coin.closest('section') ?? coin;
  area.addEventListener('pointermove', (e) => {
    if (still.matches) return;
    const r = coin.getBoundingClientRect();
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const x = clamp(((e as PointerEvent).clientX - r.left) / r.width - 0.5);
    const y = clamp(((e as PointerEvent).clientY - r.top) / r.height - 0.5);
    coin.style.transform = `rotateX(${(-y * 18).toFixed(1)}deg) rotateY(${(x * 24).toFixed(1)}deg)`;
    coin.style.setProperty('--gx', `${(50 + x * 60).toFixed(0)}%`);
    coin.style.setProperty('--gy', `${(50 + y * 60).toFixed(0)}%`);
  });
  area.addEventListener('pointerleave', () => {
    coin.style.transform = '';
  });
}

// 紙に光をあてる描画 (全ページ)。
//
// ページの地を 1 枚の紙とみなし、 見えている画面いっぱいに光をあてる。
//   朝 = 左上の窓から差す光、 昼 = 木漏れ日、 夕 = 右から低く長く伸びる窓の光、 夜 = ランプと、 窓からの月明かり
// 紙の凹凸と絵 (ロゴの水彩画) はページに付いて動き、 光は部屋の側に留まる。 だから送ると、 紙が光の中をくぐる。
// 絵は、 明るさを高さとみなして陰影を付ける。
//
// 外部のライブラリは使わない。 光も紙も止まれば、 描くのも止める (動いている間だけ requestAnimationFrame)。
// WebGL が使えないときは何もせず、 単色の地と元の <img> がそのまま見える。
//
// 光の強さ (SETTINGS) や陰の濃さを変えたら、 文字と地の明るさの比が 4.5 を下回らないか測り直す。
import { currentLight, type Light } from './light';

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 uRes, uOrg;      // 描く場所の大きさと、 ページの中での左上
uniform vec4 uView;           // 見えている範囲 (左, 上, 幅, 高さ)
uniform vec3 uRect;           // 絵の左, 上, 幅
uniform vec3 uLight, uAmb, uKey, uFill;
uniform vec4 uPane;           // 窓の光: 中心 x, y, 傾き, 伸び
uniform vec3 uMix;            // 窓, 木漏れ日, ランプ の割合
uniform float uPx, uSway;
uniform sampler2D uTex;

float hash(vec2 p){p=mod(p,289.);p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float grain(vec2 p){return noise(p*vec2(.07,.11))*.9+noise(p*vec2(.21,.16)+7.)*.5+noise(p*.5)*.22;}

// 絵の紙を、 まわりの紙へなじませる
float mask(vec2 u){vec2 a=smoothstep(vec2(0.),vec2(.05),u)*smoothstep(vec2(0.),vec2(.035),1.-u);return a.x*a.y;}
float lum(vec2 u){return dot(texture2D(uTex,clamp(u,0.,1.)).rgb,vec3(.3,.59,.11));}
float blend(vec2 u){vec2 a=smoothstep(vec2(0.),vec2(.17),u)*smoothstep(vec2(0.),vec2(.17),1.-u);
  return mask(u)*max(a.x*a.y,1.-smoothstep(.66,.80,lum(u)));}
float height(vec2 p){vec2 u=(p-uRect.xy)/uRect.z;float m=blend(u);return grain(p)*mix(1.,.35,m)+(lum(u)-.835)*m*5.5;}

// 窓の桟。 光の元から離れるほど (t.y が大きいほど) 輪郭がぼける
float panes(vec2 a){
  vec2 t=a-uPane.xy; t.x-=t.y*uPane.z; t.y/=uPane.w;
  float s=.035+.05*clamp(t.y+.6,0.,1.6);
  vec2 edge=smoothstep(vec2(0.),vec2(s*1.6),vec2(.78,.80)-abs(t));
  vec2 f=abs(fract(t/vec2(.52,.80)+vec2(.5,0.))-.5)*vec2(.52,.80);
  vec2 bar=smoothstep(vec2(.018),vec2(.018)+s,.5*vec2(.52,.80)-f);
  return edge.x*edge.y*bar.x*bar.y;
}
// 葉の影。 遠い枝の大きくぼけた影に、 近い葉の輪郭の立った影を重ねる
float leaf(vec2 q,float s){
  vec2 i=floor(q); float v=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=i+vec2(float(x),float(y)); float r=hash(g);
    float t=r*6.28+uSway*2.; vec2 d=q-g-.5-(vec2(r,hash(g+31.))-.5)*.9;
    d=vec2(cos(t)*d.x+sin(t)*d.y,cos(t)*d.y-sin(t)*d.x);
    float w=.30*(1.-d.x*d.x*3.2);
    v=max(v,step(.22,r)*(1.-smoothstep(-s,s,abs(d.y)-w*.62))*(1.-smoothstep(-s,s,abs(d.x)-.5)));
  }
  return v;
}
float leaves(vec2 a){
  vec2 q=a+vec2(uSway,uSway*.6)*.3;
  float far=smoothstep(.46,.72,noise(q*1.9+23.)*.7+noise(q*4.3+9.)*.3);
  float thick=smoothstep(.26,.46,noise(q*1.5+51.));
  float near=max(max(leaf(q*5.2,.12),leaf(q*4.1+7.,.16)),max(leaf(q*3.3+19.,.22)*.85,leaf(q*6.1+43.,.14)));
  float shade=max(far*.5,thick*near);
  return 1.-shade;
}

void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx+uOrg;
  vec2 u=(p-uRect.xy)/uRect.z; float m=blend(u);
  vec3 base=mix(vec3(.900,.874,.822)+(noise(p*.004)-.5)*.02,texture2D(uTex,clamp(u,0.,1.)).rgb,m);

  float h=height(p);
  vec3 n=normalize(vec3(h-height(p+vec2(1.1,0.)),h-height(p+vec2(0.,1.1)),1.9));
  float big=max(uView.z,uView.w);
  vec3 d=vec3(uLight.xy-p,uLight.z);
  vec3 to=normalize(d);
  float dif=max(dot(n,to),0.);
  float rel=clamp(dif/max(to.z,.2),.35,1.5); // 平らな紙を 1 とした、 凹凸の明暗
  vec2 a=(p-uView.xy-.5*uView.zw)/(.5*big);

  float sun=0.;
  if(uMix.x>.001)sun+=uMix.x*panes(a);
  if(uMix.y>.001)sun+=uMix.y*leaves(a);
  vec3 c=base*(uAmb*(.86+.14*n.z)+uKey*sun*rel);

  // 夜。 文字は明るい色なので、 絵の外では光を抑えて読めるようにする
  if(uMix.z>.001){
    float near=1.-smoothstep(.34,.53,distance(u,vec2(.5)));
    float r=length(d.xy)/big;
    float lamp=1./(1.+pow(r*2.4,2.));
    vec3 room=base*(uAmb*(1.+1.5*near)+uFill*panes(a)*rel+uKey*lamp*mix(rel*.13,dif*.92,near));
    c=mix(c,room,uMix.z);
    float ey=max(1.-smoothstep(.02,.045,distance(u,vec2(.714,.415))),1.-smoothstep(.016,.036,distance(u,vec2(.858,.433))));
    vec3 t=texture2D(uTex,clamp(u,0.,1.)).rgb;
    c+=vec3(.78,.86,.22)*ey*smoothstep(.12,.34,t.g-t.b)*uMix.z*.5;
  }
  gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);
}`;

interface Setting {
  amb: number[]; // 陰の明るさ
  key: number[]; // 光の色
  fill: number[]; // 夜の月明かりの色
  pos: [number, number]; // 光の置き場所 (画面の幅と高さに対する割合)
  z: number; // 光の高さ (画面の長いほうに対する割合)。 低いほど紙の凹凸がはっきりする
  pane: [number, number, number, number]; // 窓の光の中心 x, y・傾き・伸び (画面の中央が 0、 長いほうの端が 1)
  mix: [number, number, number]; // 窓・木漏れ日・ランプ の割合
}

const SETTINGS: Record<Light, Setting> = {
  morning: { amb: [0.8, 0.82, 0.84], key: [0.29, 0.26, 0.2], fill: [0, 0, 0], pos: [-0.1, -0.2], z: 0.32, pane: [0.02, 0.02, 0.42, 0.92], mix: [1, 0, 0] },
  noon: { amb: [0.8, 0.82, 0.84], key: [0.29, 0.28, 0.25], fill: [0, 0, 0], pos: [0.4, -0.5], z: 0.55, pane: [0.02, -0.1, 0.1, 0.8], mix: [0, 1, 0] },
  evening: { amb: [0.84, 0.77, 0.73], key: [0.34, 0.2, 0.04], fill: [0, 0, 0], pos: [1.2, 0.1], z: 0.22, pane: [0.05, 0.05, -1.05, 0.72], mix: [1, 0, 0] },
  night: { amb: [0.1, 0.135, 0.18], key: [1.35, 1.02, 0.62], fill: [0.06, 0.1, 0.17], pos: [0.5, 0.3], z: 0.2, pane: [-0.1, 0.1, 0.6, 1], mix: [0, 0, 1] },
};

const UNIFORMS = ['uRes', 'uOrg', 'uView', 'uRect', 'uLight', 'uAmb', 'uKey', 'uFill', 'uPane', 'uMix', 'uPx', 'uSway', 'uTex'] as const;
const MAX_PIXELS = 3_500_000;

type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

/** 描画の準備。 端末に描画の場所を取り上げられて戻ってきたときも、 もう一度呼ぶ */
function prepare(gl: WebGLRenderingContext, art: HTMLImageElement | null): Uniforms | null {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  if (art) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([230, 223, 210, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

  return Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Uniforms;
}

function start(canvas: HTMLCanvasElement, art: HTMLImageElement | null) {
  // 描画を CPU で肩代わりする端末では、 送るたびに重くなるので使わない
  // 光が落ち着くと描くのを止めるので、描いた中身を残しておく。残さないと、Safari の仲間で画面が組み直されたときに真っ黒になる
  const context = canvas.getContext('webgl', { antialias: false, alpha: false, failIfMajorPerformanceCaveat: true, preserveDrawingBuffer: true });
  if (!context) return;
  const gl: WebGLRenderingContext = context;
  let u = prepare(gl, art);
  if (!u) return;

  const root = document.documentElement;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pointer: [number, number] | null = null; // 画面に対する割合
  let cur: number[] | null = null;
  let raf = 0;
  let lost = false;
  let quality = 1; // 描く細かさ。 1 コマに時間がかかる端末では下げる
  let slow = 0;
  let before = 0; // 続けて描いているときだけ、 前のコマの時刻が入る
  let vh = 0;
  let lastWidth = 0;

  const wake = () => {
    if (!raf && !lost) raf = requestAnimationFrame(frame);
  };

  function frame(now: number) {
    raf = 0;
    if (lost || !u) return;
    // 続けて描いているのに 1 コマ 30 ミリ秒を超えるのが 8 回たまったら、 細かさを 1 段下げる
    const took = before ? now - before : 0;
    before = 0;
    if (took > 30) slow++;
    else if (took && took < 20 && slow) slow--;
    if (slow >= 8 && quality > 0.5) {
      quality *= 0.75;
      slow = 0;
    }
    const w = root.clientWidth;
    // iPhone では、 送るとアドレスバーが伸び縮みして高さが細かく変わる。 そのたびに描く場所を作り直したり
    // 光が揺れたりしないよう、 幅が同じで差が小さい間は、 大きいほうの高さを使い続ける
    const inner = window.innerHeight;
    vh = w !== lastWidth || Math.abs(inner - vh) > 160 ? inner : Math.max(vh, inner);
    lastWidth = w;
    const page = canvas.parentElement!.offsetHeight;
    const scroll = window.scrollY;
    // 画面より上下に少し広く描いておく。 速く送ったとき、 描くのが 1 コマ遅れても端が見えないように
    const spare = Math.round(vh * 0.2);
    const h = Math.min(vh + spare * 2, page);
    const top = Math.max(0, Math.min(scroll - spare, page - h));
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h))) * quality;
    const cw = Math.round(w * scale);
    const ch = Math.round(h * scale);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      canvas.style.height = `${h}px`;
      gl.viewport(0, 0, cw, ch);
    }
    canvas.style.transform = `translateY(${top}px)`;

    const light = currentLight();
    const s = SETTINGS[light];
    const big = Math.max(w, vh);
    const px = pointer && !still.matches ? pointer[0] - 0.5 : 0;
    const py = pointer && !still.matches ? pointer[1] - 0.5 : 0;
    // 夜はランプそのものがポインターに付いてくる。 昼の光は、 窓辺で身じろぎしたほどに少しだけ動く
    const pos =
      light === 'night' && pointer && !still.matches ? pointer : light === 'night' ? s.pos : [s.pos[0] + px * 0.5, s.pos[1] + py * 0.5];
    const want = [
      pos[0] * w, pos[1] * vh, s.z * big, ...s.amb, ...s.key, ...s.fill,
      s.pane[0] + px * 0.12, s.pane[1] + py * 0.12, s.pane[2], s.pane[3], ...s.mix, px * 0.35 + py * 0.2,
    ];
    const ease = !cur || still.matches ? 1 : 0.08;
    const from = cur ?? want;
    let left = 0;
    const c = (cur = want.map((v, i) => {
      const n = from[i] + (v - from[i]) * ease;
      left = Math.max(left, Math.abs(v - n) / Math.max(1, Math.abs(v)));
      return n;
    }));

    gl.uniform2f(u.uRes, w, h);
    gl.uniform1f(u.uPx, ch / h);
    gl.uniform2f(u.uOrg, 0, top);
    gl.uniform4f(u.uView, 0, scroll, w, vh);
    if (art) {
      const box = art.getBoundingClientRect();
      gl.uniform3f(u.uRect, box.left, box.top + scroll, box.width);
    } else {
      gl.uniform3f(u.uRect, -1e5, -1e5, 1);
    }
    gl.uniform3f(u.uLight, c[0], c[1] + scroll, c[2]);
    gl.uniform3f(u.uAmb, c[3], c[4], c[5]);
    gl.uniform3f(u.uKey, c[6], c[7], c[8]);
    gl.uniform3f(u.uFill, c[9], c[10], c[11]);
    gl.uniform4f(u.uPane, c[12], c[13], c[14], c[15]);
    gl.uniform3f(u.uMix, c[16], c[17], c[18]);
    // 木漏れ日は、 送るとゆっくり揺れる
    gl.uniform1f(u.uSway, c[19] + (still.matches ? 0 : scroll * 0.0004));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (left > 0.0015) {
      before = now;
      wake();
    }
  }

  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', wake);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return; // 指で送るたびに光が跳ぶのを防ぐ
    pointer = [e.clientX / root.clientWidth, e.clientY / window.innerHeight];
    wake();
  });
  root.addEventListener('pointerleave', () => {
    pointer = null;
    wake();
  });
  document.addEventListener('lightchange', wake);
  new ResizeObserver(wake).observe(canvas.parentElement!);
  // 書体が届くと、 高さが同じでも絵の位置だけがずれることがある
  document.fonts.ready.then(wake);
  // 描画の場所を端末に取り上げられたら、 単色の地と元の絵に戻す。 返ってきたら描きなおす
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    root.classList.remove('is-lit');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    u = prepare(gl, art);
    lost = !u;
    if (lost) return;
    frame(performance.now());
    root.classList.add('is-lit');
  });
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    cancelAnimationFrame(raf);
    raf = 0;
    wake();
  });

  frame(performance.now());
  root.classList.add('is-lit');
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-paper] canvas');
const art = document.querySelector<HTMLImageElement>('img[data-art]');
if (canvas) {
  (art ? art.decode() : Promise.resolve())
    .then(() => start(canvas, art))
    .catch(() => {
      /* 単色の地と元の絵が見えたままになる */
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

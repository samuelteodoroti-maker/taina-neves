import * as T from 'three';
import { LineSegments2 } from './vendor/LineSegments2.js';
import { LineSegmentsGeometry } from './vendor/LineSegmentsGeometry.js';
import { LineMaterial } from './vendor/LineMaterial.js';

// Medidas em metros, tiradas do desenho da logo: paredes em ±3,9, beiral em ±5,75, cumeeira em 5,5.
const LX = 3.9, INC = .672, CUME = 5.5, PE = 2.65;
const altura = x => CUME - INC * Math.abs(x);
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const suave = t => t * t * (3 - 2 * t);

export const TELHADOS = { barro: '#cf7f58', cinza: '#5d626b', madeira: '#a57c55' };
export const FACHADAS = { branca: '#f1eee8', tijolo: '#b06a4c', concreto: '#a9a9a6' };

function textura(w, h, pinta, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  pinta(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let semente = 7;
const acaso = () => (semente = (semente * 16807) % 2147483647) / 2147483647;

const texTijolo = () => textura(256, 256, (g, w, h) => {
  g.fillStyle = '#cfc4b8'; g.fillRect(0, 0, w, h);
  for (let l = 0; l < 8; l++) for (let c = -1; c < 4; c++) {
    const v = 205 + acaso() * 50; g.fillStyle = `rgb(${v},${v * .97},${v * .94})`;
    g.fillRect(c * 64 + (l % 2) * 32 + 2, l * 32 + 2, 60, 28);
  }
});
const texConcreto = () => textura(256, 256, (g, w, h) => {
  g.fillStyle = '#eee'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1600; i++) { const v = 205 + acaso() * 50; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(acaso() * w, acaso() * h, 1 + acaso() * 9, 1 + acaso() * 3); }
  g.fillStyle = 'rgba(110,110,110,.45)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
});
const texTelha = () => textura(128, 128, (g, w, h) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = 215 + acaso() * 40, d = g.createLinearGradient(x * 32, 0, x * 32 + 32, 0);
    d.addColorStop(0, `rgb(${v * .74},${v * .74},${v * .74})`); d.addColorStop(.5, `rgb(${v},${v},${v})`); d.addColorStop(1, `rgb(${v * .74},${v * .74},${v * .74})`);
    g.fillStyle = d; g.fillRect(x * 32, y * 32, 32, 32); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x * 32, y * 32 + 28, 32, 4);
  }
});
const texMadeira = () => textura(256, 128, (g, w, h) => {
  for (let y = 0; y < 4; y++) {
    const v = 212 + acaso() * 38; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y * 32, w, 31);
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(70,45,25,${acaso() * .16})`; g.fillRect(0, y * 32 + acaso() * 30, w, 1); }
    g.fillStyle = 'rgba(30,20,10,.5)'; g.fillRect(0, y * 32 + 31, w, 1);
  }
});

export function criaCena(canvas) {
  const celular = matchMedia('(max-width:820px)').matches;
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: location.hash === '#foto' });
  r.setPixelRatio(Math.min(devicePixelRatio, celular ? 1.75 : 2));
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
  const cena = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, 5, 160);

  const ceu = new T.HemisphereLight('#ffffff', '#8d8f86', 1.7), sol = new T.DirectionalLight('#fff1dc', 3.1);
  sol.position.set(-13, 19, 16); sol.castShadow = true; sol.shadow.mapSize.setScalar(celular ? 1024 : 2048);
  Object.assign(sol.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 60 }); sol.shadow.bias = -.0006; sol.shadow.normalBias = .03;
  cena.add(ceu, sol);
  const lampadas = [[-1.6, 2.2, 2.4], [2.4, 2.2, -2.6], [-2.2, 2.2, -2.6], [0, 3.1, 7]].map(p => { const l = new T.PointLight('#ffb566', 0, 13, 1.7); l.position.set(...p); cena.add(l); return l; });

  const tex = { tijolo: texTijolo(), concreto: texConcreto(), telha: texTelha(), madeira: texMadeira() };
  const G = Object.fromEntries(['base', 'corpo', 'telhado', 'jardim', 'logo', 'planta'].map(n => { const g = new T.Group(); cena.add(g); return [n, g]; }));
  const pecas = [], tracos = [], res = new T.Vector2(1, 1), ARGILA = new T.Color('#eceae6');

  // Repete a textura por metro, e não por peça.
  function uvMetro(geo, m, giro) {
    const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      let a = ax > .5 ? p.getZ(i) : p.getX(i), b = ay > .5 ? p.getZ(i) : p.getY(i);
      if (giro) [a, b] = [b, a];
      u.setXY(i, a / m, b / m);
    }
  }
  function peca(geo, cor, pos, grupo, o = {}) {
    if (o.metro) uvMetro(geo, o.metro, o.giro);
    const mat = new T.MeshStandardMaterial({ color: cor, map: o.map || null, roughness: o.asp ?? .85, metalness: 0, transparent: true, side: o.lado || T.FrontSide });
    const m = new T.Mesh(geo, mat); m.position.set(...pos); if (o.rot) m.rotation.set(...o.rot);
    m.castShadow = !o.vidro && !o.semSombra; m.receiveShadow = !o.vidro;
    G[grupo].add(m);
    const q = { m, mat, cor: new T.Color(cor), op: o.op ?? 1, vidro: o.vidro, map: o.map || null, papel: o.papel, grupo };
    pecas.push(q);
    if (!o.semTraco) {
      const l = new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(new T.EdgesGeometry(geo, 25)), linha(o.fino ? 1 : 1.6));
      l.position.copy(m.position); l.rotation.copy(m.rotation); G[grupo].add(l); tracos.push({ l, grupo });
    }
    return q;
  }
  function linha(px) { const m = new LineMaterial({ color: '#ffffff', linewidth: px, transparent: true, depthWrite: false }); m.resolution = res; return m; }
  const caixa = (w, h, d, cor, pos, grupo, o) => peca(new T.BoxGeometry(w, h, d), cor, pos, grupo, o);

  /* Maquete e jardim */
  caixa(20, .7, 23, '#7d9a62', [.6, -.36, 1.6], 'base', { semTraco: true });
  caixa(9.6, .14, 14.2, '#c9b79c', [0, .04, 1.4], 'base', { map: tex.madeira, metro: 1.6 });
  for (let i = 0; i < 4; i++) caixa(1.9, .08, .85, '#d6d3cc', [0, .02, 9.3 + i * 1.12], 'base', { fino: true });
  caixa(3.3, .1, 7.2, '#e6e1d8', [7.6, .02, 1.2], 'jardim', { fino: true });
  peca(new T.BoxGeometry(2.5, .1, 6.3), '#4fa3b5', [7.6, .05, 1.2], 'jardim', { asp: .12, semSombra: true, fino: true });
  for (const z of [6.2, 8]) { caixa(.8, .14, 1.5, '#f3efe7', [7, .34, z], 'jardim', { fino: true }); caixa(.8, .7, .12, '#f3efe7', [7, .6, z - .75], 'jardim', { fino: true, rot: [-.5, 0, 0] }); }
  const folha = (x, y, z, s, cor) => { const g = new T.IcosahedronGeometry(s, 1), p = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + .14 * Math.sin(v.x * 5.1 + v.y * 7.3 + v.z * 3.7)); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); peca(g, cor, [x, y, z], 'jardim', { semTraco: true }).mat.flatShading = true; };
  for (const [x, z, h, s] of [[-7.6, -5.2, 3.6, 1.8], [-7.7, 8.2, 2.1, 1.05], [7.6, -7, 3.9, 1.9], [-7, 1.6, 1.9, .9]]) {
    peca(new T.CylinderGeometry(.1, .17, h, 7), '#7a5a41', [x, h / 2, z], 'jardim', { semTraco: true });
    folha(x, h + s * .45, z, s, '#5c8450'); folha(x + s * .7, h + s * .05, z + s * .35, s * .68, '#6f9a5c'); folha(x - s * .65, h + s * .12, z - s * .25, s * .72, '#527747');
  }
  for (const [x, z] of [[-8.4, -8.8], [-5.4, -8.8], [-5.4, 11.8], [4.6, 11.8], [9.4, 11.6], [-8.4, 4.6]]) folha(x, .38, z, .62 + acaso() * .28, acaso() > .5 ? '#6a9358' : '#587d4a');

  /* Casa */
  const par = [], P = (w, h, d, x, y, z, dentro) => { const q = caixa(w, h, d, FACHADAS.branca, [x, y, z], 'corpo', { metro: 2, papel: dentro ? null : 'fachada' }); if (!dentro) par.push(q); };
  const V = (w, h, d, x, y, z) => caixa(w, h, d, '#a9c6cf', [x, y, z], 'corpo', { vidro: true, op: .3, asp: .08, fino: true });
  caixa(7.8, .06, 10, '#c7a47c', [0, .14, 0], 'corpo', { map: tex.madeira, metro: 1.3, semTraco: true });
  for (const x of [-LX, LX]) { // laterais com duas janelas
    const H = altura(LX) - .1;
    P(.16, H, 1.6, x, H / 2, -4.2); P(.16, H, 2.6, x, H / 2, -.1); P(.16, H, 1.4, x, H / 2, 4.3);
    for (const [z, d, s, t] of [[-2.4, 2, .95, 2.2], [2.4, 2.4, .5, 2.3]]) { P(.16, s, d, x, s / 2, z); P(.16, H - t, d, x, (H + t) / 2, z); V(.05, t - s, d, x, (s + t) / 2, z); caixa(.1, t - s, .06, '#33363e', [x, (s + t) / 2, z], 'corpo', { semTraco: true }); }
  }
  const oitao = new T.Shape([[-LX, 0], [LX, 0], [LX, altura(LX) - .1], [0, CUME - .1], [-LX, altura(LX) - .1]].map(a => new T.Vector2(...a)));
  { const g = new T.ExtrudeGeometry(oitao, { depth: .16, bevelEnabled: false }); par.push(peca(g, FACHADAS.branca, [0, 0, -5.08], 'corpo', { metro: 2, papel: 'fachada' })); }
  // frente: as linhas de construção da logo viram pilares e viga
  P(2.2, PE, .16, 2.73, PE / 2, 5); P(.12, PE, .16, -3.84, PE / 2, 5);
  V(2.1, PE, .05, -2.72, PE / 2, 5); V(.6, PE, .05, -1.2, PE / 2, 5); V(.6, PE, .05, 1.2, PE / 2, 5);
  { const s = new T.Shape([[-LX, PE], [LX, PE], [LX, altura(LX) - .1], [0, CUME - .1], [-LX, altura(LX) - .1]].map(a => new T.Vector2(...a)));
    peca(new T.ShapeGeometry(s), '#a9c6cf', [0, 0, 5], 'telhado', { vidro: true, op: .3, asp: .08, lado: T.DoubleSide, fino: true }); }
  for (const x of [-1.55, 1.55]) { caixa(.11, PE, .2, '#33363e', [x, PE / 2, 5], 'corpo', { semTraco: true }); const h = altura(1.55) - PE - .12; caixa(.11, h, .2, '#33363e', [x, PE + h / 2, 5], 'telhado', { semTraco: true }); }
  caixa(7.9, .14, .24, '#33363e', [0, PE, 5], 'telhado', { semTraco: true });
  caixa(1.66, PE - .1, .1, '#9a6b43', [0, PE / 2, 5.04], 'corpo', { map: tex.madeira, metro: 1.1, giro: true });
  caixa(.05, 1.3, .07, '#d9d9d9', [.62, 1.25, 5.13], 'corpo', { semTraco: true, semSombra: true });
  for (const x of [-4.25, 4.25]) { caixa(.7, .75, .9, '#d9d6d0', [x, .47, 5.6], 'corpo', { map: tex.concreto, metro: 1.4 }); }
  for (const s of [-1, 1]) for (const [dx, dz, e] of [[0, 0, .36], [.16, .22, .26], [-.17, -.2, .28]]) folha(s * 4.25 + dx, 1.02, 5.6 + dz, e, '#67925a');
  // divisórias
  P(2.3, PE, .12, -2.75, PE / 2, 0, 1); P(1, PE, .12, -.2, PE / 2, 0, 1); P(2.7, PE, .12, 2.55, PE / 2, 0, 1);
  P(.12, PE, 5, -.3, PE / 2, -2.5, 1); P(1.9, PE, .12, .65, PE / 2, -2.4, 1); P(.12, PE, 1.4, 1.6, PE / 2, -4.3, 1);
  // móveis
  const M = (w, h, d, cor, x, z, y = 0) => caixa(w, h, d, cor, [x, .17 + y + h / 2, z], 'corpo', { fino: true });
  M(.95, .42, 2.5, '#7d8494', -3.2, 2.5); M(.25, .8, 2.5, '#6d7484', -3.6, 2.5); M(2.2, .03, 2.8, '#d8d2c6', -2, 2.5); M(.8, .3, 1.1, '#8c6646', -1.7, 2.5);
  M(.65, .9, 3.6, '#efece6', 3.45, 2.2); M(.85, .92, 2.1, '#8c6646', 1.9, 2.3);
  for (const x of [-2.2, 2.9]) { M(1.7, .5, 2.05, '#f4f1ea', x, -3.75); M(1.7, .12, 1.25, '#7f9a75', x, -3.3, .45); }
  M(.7, .8, .5, '#ffffff', .1, -4.6); M(.9, .04, .9, '#c8d6da', 1, -4.4);

  /* Telhado */
  const ang = Math.atan(INC), xb = 5.3, comp = xb / Math.cos(ang);
  const aguas = [-1, 1].map(s => { const q = caixa(comp, .15, 12.2, TELHADOS.barro, [s * xb / 2, altura(xb / 2) + .09, .5], 'telhado', { map: tex.telha, metro: 2.1, giro: true, rot: [0, 0, -s * ang] }); return q; });
  const compV = 6.55 / Math.cos(ang);
  for (const z of [6.75, -5.75]) for (const s of [-1, 1]) caixa(compV, .24, .2, '#8f6342', [s * 2.475, altura(2.475), z + (s > 0 ? .02 : -.02)], 'telhado', { map: tex.madeira, metro: 1.1, rot: [0, 0, -s * ang] });

  /* Logo desenhada: mesma geometria da casa */
  const Z = 6.9, seg = (l, px, op = 1) => { const g = new LineSegmentsGeometry(); g.setPositions(l.flatMap(([a, b, c, d]) => [a, b, Z, c, d, Z])); const m = linha(px), o = new LineSegments2(g, m); G.logo.add(o); return { o, m, op, l }; };
  const xr = 5.75, xt = -.8;
  const logo = [
    seg([[-xr, altura(xr), -xt, CUME + INC * .8], [xr, altura(xr), xt, CUME + INC * .8]], celular ? 6 : 9),
    seg([[-LX, 0, -LX, altura(LX)], [LX, 0, LX, altura(LX)], [-.83, 0, -.83, PE], [.83, 0, .83, PE], [-.83, PE, .83, PE], [-6.8, 0, 7.1, 0],
      [-4.6, 0, -4.6, .75], [-4.6, .75, -LX, .75], [4.6, 0, 4.6, .75], [4.6, .75, LX, .75]], celular ? 2.4 : 3.4),
    seg([[-1.55, 0, -1.55, 6], [1.55, 0, 1.55, 6], [-5.7, PE, 5.6, PE]], 1.2, .6)
  ];

  /* Cotas e nomes dos cômodos */
  const cotas = (() => { const g = new LineSegmentsGeometry(), y = .22; g.setPositions([
    -3.9, y, 7.6, 3.9, y, 7.6, -3.9, y, 7.3, -3.9, y, 7.9, 3.9, y, 7.3, 3.9, y, 7.9, -5.6, y, -5, -5.6, y, 5, -5.9, y, -5, -5.3, y, -5, -5.9, y, 5, -5.3, y, 5]);
    const m = linha(1.2), o = new LineSegments2(g, m); G.planta.add(o); return m; })();
  const nomes = [['SALA', -1.7, .62, .74], ['COZINHA', 1.75, .62, .58], ['QUARTO', -2.1, -1.5, .7], ['SUÍTE', 2.1, -1.3, .7], ['BANHO', .66, -3.2, .42], ['7,80', 0, 7.05, .62], ['10,00', -6.4, 0, .62, 1]].map(([t, x, z, s, vira]) => {
    const mt = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: textura(512, 128, g => { g.fillStyle = '#fff'; g.font = '500 84px Outfit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 68); }) });
    const m = new T.Mesh(new T.PlaneGeometry(4 * s, s), mt); m.rotation.set(-Math.PI / 2, 0, vira ? Math.PI / 2 : 0); m.position.set(x, .3, z); G.planta.add(m); return mt;
  });

  /* Roteiro: p de 0 a 1 */
  const C = ['p', 'az', 'pol', 'raio', 'ty', 'logo', 'traco', 'cheio', 'pe', 'teto', 'cor', 'jardim', 'noite', 'tz'];
  const R = [
    [0, 0, 89, 7.4, 2.7, 1, 0, 0, .02, 0, 0, 0, 0, 0],
    [.07, 0, 89, 7.4, 2.7, 1, 0, 0, .02, 0, 0, 0, 0, 0],
    [.17, 0, 42, 9.6, 1.3, .12, .75, 0, .02, 0, 0, 0, 0, 1],
    [.27, 0, 1, 11.4, 0, 0, 1, 0, .02, 0, 0, 0, 0, 2.1],
    [.36, 0, 1, 11.4, 0, 0, 1, 0, .02, 0, 0, 0, 0, 2.1],
    [.47, 24, 50, 9, .8, 0, .85, .85, 1, 0, 0, 0, 0, 1.2],
    [.55, 36, 60, 9.2, 1.5, 0, .35, 1, 1, 1, 0, .3, 0, 0.6],
    [.62, 38, 64, 9.4, 1.6, 0, .3, 1, 1, 1, 0, .6, 0, 0],
    [.74, 30, 74, 9.6, 1.9, 0, 0, 1, 1, 1, 1, 1, 0, 0],
    [.84, 24, 78, 9.5, 2, 0, 0, 1, 1, 1, 1, 1, 0, 0],
    [.93, 22, 80, 9.4, 2.1, 0, 0, 1, 1, 1, 1, 1, 1, 0],
    [1, 22, 80, 9.4, 2.1, 0, 0, 1, 1, 1, 1, 1, 1, 0]
  ].map(l => Object.fromEntries(C.map((k, i) => [k, l[i]])));
  function quadro(p) {
    let i = 0; while (i < R.length - 2 && p > R[i + 1].p) i++;
    const a = R[i], b = R[i + 1], t = suave(lim((p - a.p) / (b.p - a.p)));
    return Object.fromEntries(C.map(k => [k, mix(a[k], b[k], t)]));
  }

  const est = { p: 0, alvo: 0, giro: 0, giroAlvo: 0, mx: 0, mxAlvo: 0, luz: null, noite: 0 };
  const cor = { telhado: new T.Color(TELHADOS.barro), fachada: new T.Color(FACHADAS.branca) }, corAlvo = { telhado: cor.telhado.clone(), fachada: cor.fachada.clone() };
  let W = 1, H = 1, layout = { x: 0, y: 0, lx: 1, ly: 1 }, foto = null;

  function aplica(s) {
    const grau = Math.PI / 180, az = (s.az + est.giro + est.mx * 5) * grau, pol = s.pol * grau;
    const mt = Math.tan(cam.fov * grau / 2), a = W / H;
    const dist = Math.max(s.raio / (mt * a * layout.lx * (1 + (layout.zp || 0) * (s.tz || 0) / 2.1)), s.raio * .62 / (mt * layout.ly));
    cam.position.set(Math.sin(az) * Math.sin(pol) * dist, s.ty + Math.cos(pol) * dist, (s.tz || 0) + Math.cos(az) * Math.sin(pol) * dist);
    cam.near = Math.max(1, dist - 30); cam.far = dist + 40;
    cam.up.set(0, pol < .2 ? 0 : 1, pol < .2 ? -1 : 0); cam.lookAt(0, s.ty, s.tz || 0);
    cam.setViewOffset(W, H, -layout.x * W, -mix(layout.y, layout.yf ?? layout.y, s.cor) * H, W, H);

    G.logo.visible = s.logo > .01; for (const l of logo) l.m.opacity = s.logo * l.op;
    G.planta.visible = s.traco > .6; const pv = lim((s.traco - .8) / .2) * (1 - s.cheio); cotas.opacity = pv * .8; for (const n of nomes) n.opacity = pv;
    G.corpo.scale.y = Math.max(.02, s.pe); G.telhado.position.y = (1 - s.teto) * 4; G.telhado.visible = s.teto > .01; G.jardim.visible = s.jardim > .01; G.jardim.scale.y = Math.max(.01, s.jardim);
    G.corpo.visible = G.base.visible = s.traco + s.cheio > .01;
    const n = s.noite;
    for (const q of pecas) {
      const alfa = s.cheio * (q.grupo === 'telhado' ? s.teto : q.grupo === 'jardim' ? s.jardim : 1), op = alfa * (q.vidro ? mix(.5, q.op, s.cor) : 1);
      q.m.visible = op > .01; if (!q.m.visible) continue;
      q.mat.opacity = op; const tr = op < .995; if (q.mat.transparent !== tr) { q.mat.transparent = tr; q.mat.needsUpdate = true; } q.mat.depthWrite = !q.vidro;
      const alvo = q.papel === 'fachada' ? cor.fachada : aguas.includes(q) ? cor.telhado : q.cor;
      q.mat.color.copy(ARGILA).lerp(alvo, s.cor);
      if (q.vidro) { q.mat.emissive.set('#ff9d3c'); q.mat.emissiveIntensity = n * .95; q.mat.opacity = mix(op, .62, n); }
      const mapa = s.cor > .35 ? q.map : null; if (q.mat.map !== mapa) { q.mat.map = mapa; q.mat.needsUpdate = true; }
    }
    for (const t of tracos) { const f = t.grupo === 'telhado' ? s.teto : t.grupo === 'jardim' ? s.jardim : 1; t.l.material.opacity = s.traco * f; t.l.visible = s.traco * f > .02; t.l.material.color.set(s.cheio > .5 ? '#5b6070' : '#ffffff'); }
    ceu.intensity = mix(1.7, .42, n); sol.intensity = mix(3.1, .55, n); sol.color.set('#fff1dc').lerp(new T.Color('#8fa4d8'), n);
    lampadas.forEach((l, i) => l.intensity = n * (i === 3 ? 26 : 30));
    r.render(cena, cam);
  }
  const ouvintes = [];
  let ativo = false, visivel = true;
  function passo() {
    ativo = false; if (!visivel || foto) return;
    est.p += (est.alvo - est.p) * .13; est.giro += (est.giroAlvo - est.giro) * .12; est.mx += (est.mxAlvo - est.mx) * .07;
    if (Math.abs(est.alvo - est.p) < .0003) est.p = est.alvo;
    const s = quadro(est.p), nAlvo = est.luz === null ? s.noite : est.luz === 'noite' ? 1 : 0;
    est.noite += est.luz === null ? nAlvo - est.noite : (nAlvo - est.noite) * .1; s.noite = est.noite;
    let muda = Math.abs(est.noite - nAlvo);
    for (const k in cor) { cor[k].lerp(corAlvo[k], .12); muda += Math.abs(cor[k].r - corAlvo[k].r) + Math.abs(cor[k].g - corAlvo[k].g) + Math.abs(cor[k].b - corAlvo[k].b); }
    aplica(s); for (const f of ouvintes) f(est.p, s);
    if (est.p !== est.alvo || muda > .004 || Math.abs(est.giro - est.giroAlvo) > .02 || Math.abs(est.mx - est.mxAlvo) > .002) acorda();
  }
  function acorda() { if (!ativo) { ativo = true; requestAnimationFrame(passo); } }
  function mede(l) { layout = l; W = canvas.clientWidth; H = canvas.clientHeight; r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); res.set(W, H); for (const t of [...tracos.map(t => t.l.material), ...logo.map(l => l.m), cotas]) t.resolution.set(W, H); acorda(); }

  function escolheFachada(k) {
    corAlvo.fachada.set(FACHADAS[k]); const m = { tijolo: tex.tijolo, concreto: tex.concreto }[k] || null;
    for (const q of pecas) if (q.papel === 'fachada') q.map = m; acorda();
  }
  return {
    mede, acorda, quadro,
    vai: p => { est.alvo = lim(p); if (p < .84) { est.luz = null; est.giroAlvo = 0; } acorda(); },
    salta: p => { est.alvo = est.p = lim(p); acorda(); },
    gira: g => { est.giroAlvo = lim(g, -150, 150); acorda(); }, giro: () => est.giroAlvo,
    mouse: x => { est.mxAlvo = x; acorda(); },
    telhado: k => { corAlvo.telhado.set(TELHADOS[k]); acorda(); }, fachada: escolheFachada, luz: v => { est.luz = v; acorda(); },
    visivel: v => { visivel = v; if (v) acorda(); }, ouve: f => ouvintes.push(f),
    // só para gerar as imagens em ferramentas/
    fotografa: (s, l, cores = {}) => { foto = 1; for (const k in cores) { corAlvo[k].set((k === 'telhado' ? TELHADOS : FACHADAS)[cores[k]]); cor[k].copy(corAlvo[k]); if (k === 'fachada') escolheFachada(cores[k]); } mede(l); est.giro = est.mx = 0; aplica({ ...quadro(s.p), ...s }); }
  };
}

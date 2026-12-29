// 이펙트 부품: 모두 시간의 순수 함수라 어느 프레임이든 똑같이 다시 그려진다
import { rng } from './engine.js';
export const PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const eo = (x, p = 3) => 1 - Math.pow(1 - clamp(x), p), ei = (x, p = 3) => Math.pow(clamp(x), p), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const MAG = [1.25, .10, .95], VIO = [.42, .10, 1.35], PINK = [1.5, .75, 1.35], ORG = [1.5, .52, .10], BRN = [.42, .24, .12], HOT = [1.25, 1.05, .85], CYA = [.25, .95, 1.25], WHT = [1.05, 1.05, 1.1];

// 한 프레임 동안 그릴 것을 모으는 통
export class Bag {
  constructor() { this.back = []; this.front = []; this.pb = []; this.pf = []; this.sb = []; this.sf = []; this.ground = []; this.lights = []; this.rings = []; this.shake = 0; this.flash = 0; this.flashC = [1, 1, 1]; this.blur = 0; this.ca = 0; this.inv = false; this.top = []; }
  light(x, y, r, k, c) { if (k > .01) this.lights.push([x, y, r, k, ...c]); }
}
export const P = (a, x, y, sx, sy, rot, type, seed, c, al) => { if (al > .004) a.push(x, y, sx, sy, rot, type, seed, 0, c[0], c[1], c[2], al); };

export function ribbon(pts, wIn, wOut, sd) { // pts:[x,y][]  법선 방향으로 폭을 준다
  const n = pts.length, v = new Float32Array(n * 12); let len = 0;
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); const u = i / (n - 1), p = wIn(u), q = wOut(u), s = sd ? sd(u) : 1; v.set([pts[i][0] - dy * p, pts[i][1] + dx * p, u, 0, s, 0, pts[i][0] + dy * q, pts[i][1] - dx * q, u, 1, s, 0], i * 12); }
  return { v, len };
}
// 원판 위를 도는 참격(기울인 타원 → 3D처럼 보임)
export function slash(g, lt, o) {
  const d = o.dur || .6; if (lt < 0 || lt > d) return; const dir = o.dir || 1, N = 72, v = new Float32Array(N * 12), wd = (o.w || .45) * (o.type ? 1.1 : 1.25), c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), life = lt / d;
  const grow = 1 + .07 * eo(life, 2); let len = 0, px, py;
  for (let i = 0; i < N; i++) { const u = i / (N - 1), th = lerp(o.a0, o.a1, u), sn = Math.sin(th), cs = Math.cos(th); const pf = Math.pow(Math.sin(PI * clamp(.03 + u * .94)), .55) * (.45 + .55 * u) * (o.split ? 1 + .45 * sn : 1);
    const pt = k => { const x = cs * o.rx * k * grow, y = sn * o.ry * k * grow; return [o.x + (c * x - s * y) * dir, o.y + s * x + c * y]; };
    const a = pt(1 - wd * pf), b = pt(1 + .10 * pf); if (i) len += Math.hypot(b[0] - px, b[1] - py);[px, py] = b; v.set([...a, u, 0, sn, 0, ...b, u, 1, sn, 0], i * 12); }
  const r = { v, len, type: o.type || 0, life, head: 1.08 * eo(lt / (o.sweep || .11), 2), tail: -.3 + Math.max(0, life - .3) * (o.trail ?? .9), seed: o.seed || 0, i: o.i ?? 1, c1: o.c1 || MAG, c2: o.c2 || VIO, c3: o.c3 || PINK };
  if (o.split) { g.back.push(e => e.ribbon(r, 1)); g.front.push(e => e.ribbon(r, -1)); } else (o.behind ? g.back : g.front).push(e => e.ribbon(r, 0));
}
export const blade = (g, lt, o) => slash(g, lt, { type: 1, c1: ORG, c2: BRN, c3: HOT, w: .34, ...o });
// 찌르기 빔
export function beam(g, lt, o) {
  const d = o.dur || .7; if (lt < 0 || lt > d) return; const N = 40, life = lt / d, dx = o.x1 - o.x0, dy = o.y1 - o.y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, pts = []; for (let i = 0; i < N; i++) { const u = i / (N - 1), w = Math.sin(u * 9 + lt * 14) * (o.wob ?? 7) * (1 - u); pts.push([o.x0 + dx * u + nx * w, o.y0 + dy * u + ny * w]); }
  const W = o.w || 62, wf = u => W * Math.pow(clamp(u * 5), .5) * (u < .72 ? 1 : Math.pow(clamp((1 - u) / .28), .8)) * (1 - .35 * life);
  const r = { ...ribbon(pts, wf, wf), type: o.type || 0, life, head: 1.1 * eo(lt / (o.sweep || .08), 2), tail: -.4 + life * .8, seed: o.seed || 0, i: o.i ?? 1, c1: o.c1 || MAG, c2: o.c2 || VIO, c3: o.c3 || PINK }; (o.behind ? g.back : g.front).push(e => e.ribbon(r, 0));
}
// 직선 섬광(검이 지나간 자리)
export function streak(g, lt, o) { const d = o.dur || .45; if (lt < 0 || lt > d) return; const L = o.len || 700, c = Math.cos(o.ang), s = Math.sin(o.ang), h = L / 2, w = (o.w || 26) * (1 - .55 * lt / d), pts = []; for (let i = 0; i < 24; i++) { const u = i / 23 - .5; pts.push([o.x + c * u * 2 * h, o.y + s * u * 2 * h]); } const f = u => w * Math.pow(Math.sin(PI * clamp(u, .002, .998)), .8); const r = { ...ribbon(pts, f, f), type: 4, life: lt / d, head: 1.1 * eo(lt / .06, 2), seed: o.seed || 0, i: o.i ?? 1, c1: o.c1 || ORG, c2: o.c1 || ORG, c3: o.c3 || HOT }; (o.behind ? g.back : g.front).push(e => e.ribbon(r, 0)); }
export function bez(p, n = 40) { const o = []; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = 1 - t; o.push([0, 1].map(k => a * a * a * p[0][k] + 3 * a * a * t * p[1][k] + 3 * a * t * t * p[2][k] + t * t * t * p[3][k])); } return o; }
export function tail(g, pts, o = {}) { const f = u => (o.w || 13) * (1 - .55 * u); const r = { ...ribbon(pts, f, f), type: 2, life: 0, seed: 0, i: o.i ?? 1, c1: [.50, .22, 1.5], c2: [.24, .05, .9], c3: [.9, .7, 1.4] }; (o.back ? g.back : g.front).push(e => e.ribbon(r, 0)); }

// 입자 묶음
export function sparks(g, lt, o) {
  if (lt < 0 || lt > (o.life || .7) * 1.3) return; const R = rng(o.seed || 1), n = o.n || 40, k = o.drag ?? 4.5, G = o.grav ?? 700;
  for (let i = 0; i < n; i++) { const a = (o.ang || 0) + (R() - .5) * (o.spread ?? 2 * PI), v = lerp(o.v0 || 200, o.v1 || 1300, Math.pow(R(), 1.6)), L = (o.life || .7) * (.45 + .85 * R()), sz = (o.size || 5) * (.45 + R()), sd = R(), jx = (R() - .5) * (o.jit || 10), jy = (R() - .5) * (o.jit || 10); if (lt > L) continue;
    const e = Math.exp(-k * lt), vx = Math.cos(a) * v, vy = Math.sin(a) * v, q = (1 - e) / k; let x = o.x + jx + vx * q, y = o.y + jy + vy * q + G * lt * lt * .5; const ux = vx * e, uy = vy * e + G * lt, sp = Math.hypot(ux, uy), f = 1 - lt / L; if (o.floor !== false && y > 6) y = 6 - (y - 6) * .12;
    if (o.type === undefined || o.type === 0) P(g.pf, x, y, Math.max(sz * 1.6, sp * .028 + sz), sz * (.35 + .65 * f), Math.atan2(uy, ux), 0, sd, o.c || ORG, Math.pow(f, .6) * (o.a ?? 1.6));
    else P(o.behind ? g.pb : g.pf, x, y, sz * (.5 + .5 * f), sz * (.5 + .5 * f) * (o.flat || 1), sd * 7 + lt * (sd - .5) * 14, o.type, sd, i % 3 && o.c2 ? o.c2 : o.c, Math.min(1, f * 2) * (o.a ?? 1)); }
}
export function smoke(g, lt, o) { // 피어오르는 연기
  const L0 = o.life || 1.2; if (lt < 0 || lt > L0 * 1.5) return; const R = rng(o.seed || 3), n = o.n || 14; for (let i = 0; i < n; i++) { const L = L0 * (.6 + .8 * R()), dx = (R() - .5) * (o.sx || 200), dy = (R() - .5) * (o.sy || 60), vx = (o.vx || 0) * (.4 + R()) + (R() - .5) * (o.sv || 120), vy = (o.vy ?? -60) * (.4 + R()), sz = (o.size || 90) * (.6 + .8 * R()), sd = R(), w = R(); if (lt > L) continue; const f = lt / L, q = eo(lt / 1.2, 2); const a = Math.min(1, f * 9) * Math.pow(1 - f, 1.3) * (o.a ?? 1); P(o.behind ? g.sb : g.sf, o.x + dx + vx * q, o.y + dy + vy * q, sz * (.6 + .9 * q), sz * (.55 + .75 * q), sd * 6 + lt * (w - .5), o.dark ? 4 : 3, sd * 9, w < .5 && o.c2 ? o.c2 : (o.c || VIO), a); }
}
export function stream(g, t, t0, t1, o) { // 지속 방출
  const R0 = o.rate || 40, L = o.life || .8, i0 = Math.max(0, Math.floor((t - L * 1.4 - t0) * R0)), i1 = Math.min(Math.floor((t - t0) * R0), Math.floor((t1 - t0) * R0)); for (let i = i0; i <= i1; i++) { const R = rng(i * 31 + (o.seed || 0)); const lt = t - t0 - i / R0, l = L * (.6 + .7 * R()); if (lt < 0 || lt > l) continue; const f = lt / l, x0 = typeof o.x === 'function' ? o.x(t0 + i / R0) : o.x, y0 = typeof o.y === 'function' ? o.y(t0 + i / R0) : o.y; const x = x0 + (R() - .5) * (o.sx || 100) + ((o.vx || 0) + (R() - .5) * (o.sv || 40)) * lt, y = y0 + (R() - .5) * (o.sy || 40) + (o.vy || -120) * (.5 + R()) * lt + (o.grav || 0) * lt * lt / 2, sz = (o.size || 20) * (.5 + R()), sd = R(); const a = Math.min(1, f * 6) * (1 - f) * (o.a ?? 1); const T = o.type ?? 1; if (T === 0) P(o.behind ? g.pb : g.pf, x, y, sz * 3, sz * .6, Math.atan2(o.vy || -120, o.vx || .1), 0, sd, o.c, a); else P(o.behind ? (T === 3 || T === 4 ? g.sb : g.pb) : (T === 3 || T === 4 ? g.sf : g.pf), x, y, sz * (1 + (o.grow || 0) * f), sz * (1 + (o.grow || 0) * f), sd * 6 + lt, T, sd * 9, o.c, a); }
}
export const flare = (g, x, y, s, a, c, rot = 0, thin = .32) => { P(g.pf, x, y, s, s * thin, rot, 8, 0, c, a); };
export function crack(g, lt, o) { const d = o.dur || 2.4; if (lt < 0 || lt > d) return; const k = eo(lt / .12, 3), a = Math.pow(1 - lt / d, 1.4); P(g.ground, o.x, 4, (o.r || 260) * k, (o.r || 260) * .26 * k, 0, 10, o.seed || 1, o.c || VIO, a); }
export function ring(g, lt, o) { const d = o.dur || .55; if (lt < 0 || lt > d) return; const f = lt / d, r = (o.r || 420) * eo(f, 3), fl = o.flat || 1; P(o.gnd ? g.ground : g.pf, o.x, o.y, r, r * fl, 0, 9, 0, o.c || MAG, (1 - f) * (1 - f) * (o.a ?? 1.2)); if (o.dist !== 0) g.rings.push([o.x, o.y, r, (o.dist || .035) * (1 - f)]); }
export function rocks(g, lt, o) { sparks(g, lt, { type: 5, n: o.n || 12, x: o.x, y: 0, ang: -PI / 2 + (o.lean || 0), spread: 2.0, v0: 250, v1: 1000, drag: .9, grav: 1700, life: 1.2, size: 15, c: [.26, .25, .22], c2: [.17, .18, .17], seed: o.seed || 5, a: 1 }); }

// 타격 한 방: 섬광 + 불꽃 + 충격파 + 조명 + 흔들림
export function hit(g, lt, o) {
  if (lt < 0 || lt > 2.6) return; const k = o.k || 1, m = o.kind || 'snake', dir = o.dir || 1, sd = o.seed || 1, c = m === 'snake' ? MAG : m === 'white' ? WHT : ORG, y = o.y ?? -120; const x = o.x;
  if (lt < .22) { const f = 1 - lt / .22; flare(g, x, y, 400 * k * (.7 + .5 * f), f * 1.15, c, (sd % 7 - 3) * .13); flare(g, x, y, 230 * k * f, f * 1.0, HOT, 1.2 + sd % 5 * .3); P(g.pf, x, y, 130 * k, 130 * k, 0, 1, 0, c, f * .9); }
  if (m === 'snake') { sparks(g, lt, { x, y, seed: sd, n: 34 * k | 0, ang: dir > 0 ? -.15 : PI + .15, spread: 2.2, v0: 200, v1: 1700 * k, size: 4.5, c: PINK, life: .55 }); sparks(g, lt, { x, y, seed: sd + 9, n: 13 * k | 0, ang: dir > 0 ? -.2 : PI + .2, spread: 1.7, v0: 300, v1: 1500 * k, size: 6, c: ORG, life: .5 }); sparks(g, lt, { x, y, seed: sd + 3, type: 2, n: 24 * k | 0, v0: 80, v1: 900 * k, size: 9, c: [1.3, .05, .30], c2: [.6, .1, 1.2], life: 1.1, grav: 260, drag: 3.2 }); smoke(g, lt, { x: x + dir * 30, y: y + 50, seed: sd, n: 9 * k | 0, size: 75 * k, c: [.45, .08, 1.1], c2: [.75, .08, .9], vx: dir * 190 * k, life: 1.0, a: .55 }); streak(g, lt, { x: x + dir * 70, y, ang: (sd % 5 - 2) * .06, len: 620 * k, w: 15 * k, c1: ORG, dur: .3 }); }
  else if (m === 'fire') { sparks(g, lt, { x, y, seed: sd, n: 48 * k | 0, ang: dir > 0 ? -.35 : PI + .35, spread: 2.4, v0: 180, v1: 1700 * k, size: 5.5, c: ORG, life: .75 }); sparks(g, lt, { x, y, seed: sd + 5, type: 6, n: 9 * k | 0, v0: 80, v1: 620, size: 21, c: [.35, .85, 1.0], life: .8, grav: 800 }); smoke(g, lt, { x, y: y + 60, seed: sd, n: 9, size: 85 * k, c: [.20, .12, .07], c2: [.13, .09, .07], dark: 1, vx: dir * 200, life: 1.1, a: .5 }); streak(g, lt, { x, y, ang: (o.ang ?? -.25) * dir, len: 860 * k, w: 19 * k, dur: .42 }); }
  else { sparks(g, lt, { x, y, seed: sd, n: 40 * k | 0, ang: dir > 0 ? -.2 : PI + .2, spread: 2.3, v0: 200, v1: 1900 * k, size: 4.5, c: WHT, life: .6 }); sparks(g, lt, { x, y, seed: sd + 5, n: 12, ang: dir > 0 ? 0 : PI, spread: 1.4, v0: 300, v1: 1500, size: 5, c: ORG, life: .6 }); smoke(g, lt, { x, y: y + 40, seed: sd, n: 11, size: 100 * k, c: [.42, .43, .46], vx: dir * 260, life: 1.0, a: .5 }); streak(g, lt, { x, y, ang: (o.ang ?? .12) * dir, len: 1100 * k, w: 24 * k, c1: WHT, c3: WHT, dur: .45 }); }
  ring(g, lt, { x, y, r: 360 * k, c, a: .16, dist: .022 * k }); if (k > 1.15) { rocks(g, lt, { x, n: 9 * k | 0, seed: sd }); crack(g, lt, { x, r: 230 * k, c: m === 'snake' ? VIO : m === 'fire' ? ORG : [.6, .6, .7], seed: sd }); }
  const f = Math.exp(-lt * 6); g.light(x, y, 430 * k, f * 1.25, c); g.shake += k * .75 * Math.exp(-lt * 7); if (lt < .1) { g.flash += .05 * k * (1 - lt / .1); g.flashC = c.map(v => Math.min(1, v * .6 + .4)); } g.blur += .013 * k * Math.exp(-lt * 14); g.ca += .004 * k * Math.exp(-lt * 8);
}
// 흰 회오리(앞뒤로 나눠 감싼다)
export function tornado(g, lt, o) { const d = o.dur; if (lt < 0 || lt > d) return; for (let k = 0; k < 30; k++) { const u = ((k * .137 + lt * .9) % 1), th = k * 2.4 + lt * (11 - 4 * u), rx = 60 + 190 * Math.pow(u, 1.2), s = Math.sin(th), sz = 80 + 85 * u; P(s < 0 ? g.sb : g.sf, o.x + Math.cos(th) * rx, 20 - u * 580 + s * rx * .2, sz * 1.35, sz * .8, th * .15, 3, k * 1.7, [.55, .57, .62], Math.sin(PI * u) * .5 * ss(0, .08, lt / d) * (1 - ss(.7, 1, lt / d))); } const a = ss(0, .08, lt / d) * (1 - ss(.7, 1, lt / d)); for (let i = 0; i < 13; i++) { const u = i / 12, y = 10 - u * 560, rx = (75 + 190 * Math.pow(u, 1.25)) * (1 + .1 * Math.sin(lt * 9 + i)), ph = lt * (15 - 5 * u) + i * 2.1, x = o.x + Math.sin(lt * 5 + u * 5) * 22 * u, N = 40, v = new Float32Array(N * 12); for (let k = 0; k < N; k++) { const q = k / (N - 1), th = ph + q * 5.4, c = Math.cos(th), s = Math.sin(th), w = 62 + 34 * u; v.set([x + c * rx, y + s * rx * .2 - w, q, 0, s, 0, x + c * rx * .94, y + s * rx * .2 + w, q, 1, s, 0], k * 12); } const r = { v, len: rx * 5, type: 5, life: .1 + .5 * lt / d, seed: i * .137, i: a * .62, c1: [.8, .82, .88], c2: WHT }; g.back.push(e => e.ribbon(r, 1)); g.front.push(e => e.ribbon(r, -1)); } }
// 먹 붓선
export function ink(g, lt, o) { if (lt < 0) return; const f = u => (o.w || 60) * (.25 + .75 * Math.sin(PI * Math.pow(clamp(u, 0, 1), .6))) * (1 + .14 * Math.sin(u * 23)); const r = { ...ribbon(o.pts, f, f), type: 3, life: clamp(lt / (o.dur || 1.6)), head: 1.1 * eo(lt / (o.sweep || .12), 2), tail: -.5, seed: o.seed || .3, i: 1, c1: WHT, c2: WHT }; g.front.push(e => e.ribbon(r, 0)); }

// 부드러운 곡선: 조절점을 모두 지난다 (같은 간격으로 다시 나눈다)
export function spline(c, n = 120) {
  const q = [c[0].map((v, k) => 2 * v - c[1][k]), ...c, c[c.length - 1].map((v, k) => 2 * v - c[c.length - 2][k])], o = []; for (let i = 1; i < q.length - 2; i++) for (let j = 0; j < 26; j++) { const t = j / 26, a = t * t, b = a * t; o.push([0, 1].map(k => .5 * (2 * q[i][k] + (q[i + 1][k] - q[i - 1][k]) * t + (2 * q[i - 1][k] - 5 * q[i][k] + 4 * q[i + 1][k] - q[i + 2][k]) * a + (3 * q[i][k] - q[i - 1][k] - 3 * q[i + 1][k] + q[i + 2][k]) * b))); } o.push(c[c.length - 1].slice());
  const d = [0]; for (let i = 1; i < o.length; i++) d.push(d[i - 1] + Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1])); const L = d[d.length - 1], r = []; let k = 0; for (let i = 0; i < n; i++) { const w = L * i / (n - 1); while (k < d.length - 2 && d[k + 1] < w) k++; const f = (w - d[k]) / (d[k + 1] - d[k] || 1); r.push([lerp(o[k][0], o[k + 1][0], f), lerp(o[k][1], o[k + 1][1], f)]); } return { p: r, L };
}
// 입체 뱀: pts 를 지나는 몸통 + 광선 추적 머리.  grow 0→1 로 땅에서 솟는다
export function serpent(g, o) {
  if (o.grow <= .02) return; const N = 240, C = 8, S = spline(o.pts, N * 2), vis = S.L * o.grow, R = o.R, v = new Float32Array(C * (N * 2 + 2) * 6), row = [], at = s => { const q = clamp(s / S.L) * (S.p.length - 1), i = Math.min(S.p.length - 2, Math.floor(q)), f = q - i; return [lerp(S.p[i][0], S.p[i + 1][0], f), lerp(S.p[i][1], S.p[i + 1][1], f)]; };
  const wv = s => { const u = s / vis, a = at(s), b = at(s + 4), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = Math.sin((vis - s) / (R * 3.1) + o.t * 5 + o.seed * 9) * R * .16 * Math.sin(PI * clamp(u)); return [a[0] - dy / l * w, a[1] + dx / l * w]; };
  let hx, hy, tx, ty; for (let i = 0; i < N; i++) { const s = vis * i / (N - 1), a = wv(Math.max(0, s - 3)), b = wv(Math.min(vis, s + 3)), c = wv(s); let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const h = vis - s, rr = R * (1 + .16 * ss(R * 1, R * 5, h) - .55 * ss(.45, 1, h / S.L) + .02 * Math.sin(h / R - o.t * 6)), w = rr * 1.45; row.push([c[0], c[1], dx, dy, w, i / (N - 1), h, rr]); if (i === N - 1) { [hx, hy] = c; tx = dx; ty = dy; } }
  // 폭 방향으로 잘게 나눠야 굽은 곳에서도 비늘이 어긋나지 않는다 (배 쪽 -1 … 등 쪽 1.45)
  const vx = (q, k) => { const X = lerp(-1.0, 1.45, k / C), z = X / 1.45; return [q[0] + q[3] * q[4] * z, q[1] - q[2] * q[4] * z, q[5], z * .5 + .5, q[6], q[7]]; }; let n = 0; const add = a => { v.set(a, n); n += 6; };
  for (let k = 0; k < C; k++) { add(vx(row[0], k)); for (const q of row) { add(vx(q, k)); add(vx(q, k + 1)); } add(vx(row[N - 1], k + 1)); }
  const L = o.front ? g.front : g.back, ta = Math.atan2(ty, tx); let da = (o.aim ?? ta) - ta; da = Math.atan2(Math.sin(da), Math.cos(da)); const rot = ta + clamp(da, -1.25, 1.25) * ss(.5, 1, o.grow), a = o.a ?? 1, fy = Math.cos(rot) < 0 ? -1 : 1;
  L.push(e => e.ribbon({ v, len: vis, type: 6, life: o.dis || 0, seed: o.seed, i: a, c1: MAG, c2: VIO, c3: PINK }, 0)); L.push(e => e.head({ x: hx, y: hy, rot, fy, u: R * 2, open: o.open, yaw: o.yaw ?? .4, roll: o.roll ?? .3, dis: o.dis || 0, seed: o.seed, a }));
  const k = (1 - (o.dis || 0)) * a, mx = hx + Math.cos(rot) * R * 2.6, my = hy + Math.sin(rot) * R * 2.6; g.light(mx, my, 240 + R * 3, .45 * k * (1 + o.open), MAG);
  // 머리 뒤로 흩날리는 갈기와 눈빛 꼬리
  const cr = Math.cos(rot), sr = Math.sin(rot), loc = (x, y) => [hx + (cr * x + sr * y * fy) * R * 2, hy + (sr * x - cr * y * fy) * R * 2];
  if (k > .3) { [[.35, .50, .95, 1.55, .20], [.05, .52, .55, 1.75, .17], [.10, .30, .25, 1.35, .14], [.25, -.30, -.45, 1.15, .13]].forEach(([x, y, up, len, w], i) => { const pts = []; for (let j = 0; j < 22; j++) { const u = j / 21, q = Math.sin(o.t * 11 - u * 5 + i * 1.7 + o.seed * 20) * .16 * u; pts.push(loc(x - len * u, y + (up - y) * Math.pow(u, .75) + q)); } const f = u => w * R * 2 * Math.pow(Math.sin(PI * Math.pow(clamp(u, .001, 1), .45)), .9) * (1 - .4 * u); const m = { ...ribbon(pts.reverse(), u => f(1 - u), u => f(1 - u) * .5), type: 0, life: .16 + .5 * (o.dis || 0), head: 1.2, tail: -.1, seed: o.seed + i * .23, i: a, c1: MAG, c2: VIO, c3: PINK }; L.splice(L.length - 1, 0, e => e.ribbon(m, 0)); });
    const E = loc(1.10, .19), W = (o.trail || 0) + .25; const pt = []; for (let j = 0; j < 14; j++) { const u = j / 13; pt.push([E[0] - (cr * 1.5 * W * u - sr * fy * .10 * Math.sin(u * 5 + o.t * 9)) * R * 2, E[1] - (sr * 1.5 * W * u + cr * fy * .10 * Math.sin(u * 5 + o.t * 9)) * R * 2]); } const ew = u => R * .10 * Math.pow(u, .7); L.push(e => e.ribbon({ ...ribbon(pt.reverse(), ew, ew), type: 4, life: .15, head: 1.2, tail: -.4, seed: o.seed, i: .55 * k, c1: PINK, c2: PINK, c3: WHT }, 0)); P(o.front ? g.pf : g.pb, E[0], E[1], R * 1.9, R * .42, rot, 8, 0, PINK, .55 * k); }
  return { x: hx, y: hy, mx, my, rot };
}

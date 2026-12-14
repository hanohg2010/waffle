/* 하프물범 와플가게 — 물범이랑 놀기 (쓰다듬기 + 간식 주기)
   털 한 올 한 올이 손가락 방향으로 쓸리고, 몸이 말랑하게 눌렸다가 돌아와요. */
(function(){
'use strict';
const SNACKS = [
  {id:'fish', e:'🐟', n:'생선', joy:.22, c:['#9CC3E6','#6E9CC8'], say:['냠냠! 생선 최고', '바다 냄새~ 🌊', '더 줘요!']},
  {id:'shrimp', e:'🦐', n:'새우', joy:.25, c:['#FF9C7A','#F26B4A'], say:['톡톡 터지는 맛!', '새우 좋아 🦐', '냠냠냠']},
  {id:'squid', e:'🦑', n:'오징어', joy:.2, c:['#F6B0C8','#E28AA8'], say:['쫄깃쫄깃~', '오징어 씹는 중…', '냠!']},
  {id:'waffle', e:'🧇', n:'미니 와플', joy:.4, c:['#F6C25A','#D8962A'], say:['와플이다!! 최고야 💛', '1학년 5반 와플 1등!', '바삭바삭 행복해']}
];
const FULL_MAX = 5, DIGEST = 40000; // 40초마다 배가 하나씩 꺼져요
let box, cv, cx2, W = 0, H = 0, DPR = 1, raf = 0, OPTS = {}, T0 = 0;
let seal = null, fur = [], edge = [], outline = [], parts = [], drag = null, stroke = null, sayT = 0, hinted = false;
let ac = null, purrG = null, purrOn = false;
const st = (k, d) => { try { const v = localStorage.getItem('wf.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const ss = (k, v) => { try { localStorage.setItem('wf.' + k, JSON.stringify(v)); } catch (e) {} };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

function fullNow(){
  const f = st('petFull', {v:0, t:Date.now()}), n = Math.floor((Date.now() - f.t) / DIGEST);
  const v = Math.max(0, f.v - n); if (n) ss('petFull', {v, t:v ? f.t + n * DIGEST : Date.now()}); return v;
}
function addFull(){ const v = Math.min(FULL_MAX, fullNow() + 1); const f = st('petFull', {v:0, t:Date.now()}); ss('petFull', {v, t:f.v ? f.t : Date.now()}); }

/* ---------- 소리: 가르릉(연속) · 바삭 ---------- */
function audio(){
  if (!OPTS.sound()) return null;
  try {
    if (!ac){
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++){ last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      const am = ac.createGain(); am.gain.value = 0.5;
      const lfo = ac.createOscillator(); lfo.frequency.value = 24; const lg = ac.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
      const hum = ac.createOscillator(); hum.type = 'sine'; hum.frequency.value = 52; const hg = ac.createGain(); hg.gain.value = 0.35; hum.connect(hg); hg.connect(am);
      purrG = ac.createGain(); purrG.gain.value = 0;
      src.connect(lp); lp.connect(am); am.connect(purrG); purrG.connect(ac.destination);
      src.start(); lfo.start(); hum.start();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch (e) { return null; }
}
function purr(level){ if (!purrG || !ac) return; purrG.gain.setTargetAtTime(OPTS.sound() ? level * 0.16 : 0, ac.currentTime, 0.12); }
function crunch(){
  const a = audio(); if (!a) return;
  const t = a.currentTime, n = a.createBufferSource(), b = a.createBuffer(1, a.sampleRate * 0.08, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  n.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rnd(1500, 2800); f.Q.value = 0.8;
  const g = a.createGain(); g.gain.value = 0.35; n.connect(f); f.connect(g); g.connect(a.destination); n.start(t);
}
function chirp(up){
  const a = audio(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(up ? 620 : 520, t); o.frequency.exponentialRampToValueAtTime(up ? 980 : 360, t + 0.18);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.25);
}
const buzz = ms => { try { if (window.WF && WF.buzz) WF.buzz(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

/* ---------- 물범 만들기 ---------- */
function build(){
  const R = Math.min(W * 0.37, H * 0.3);
  seal = {cx:W / 2, cy:H * 0.5, R, lean:0, leanT:0, sq:0, joy:st('petJoy', 0) * 0.5, close:0, blink:0, nextBlink:performance.now() + 2500,
    look:{x:0, y:0}, mouth:0, chomp:0, flap:0, shake:0, glow:0};
  outline = [];
  const N = 56;
  for (let i = 0; i < N; i++){
    const a = i / N * Math.PI * 2, s = Math.sin(a);
    outline.push({x:Math.cos(a) * R * 1.08, y:s * R * (s > 0 ? 0.86 : 0.98), ox:0, oy:0, vx:0, vy:0});
  }
  fur = [];
  let tries = 0;
  while (fur.length < 650 && tries++ < 9000){
    const x = rnd(-1.08, 1.08) * R, y = rnd(-0.98, 0.86) * R;
    const ny = y > 0 ? y / (R * 0.86) : y / (R * 0.98);
    if ((x / (R * 1.08)) ** 2 + ny ** 2 > 0.96) continue;
    if (((x) / (R * 0.62)) ** 2 + ((y + R * 0.12) / (R * 0.34)) ** 2 < 1 && Math.random() < 0.85) continue; // 얼굴은 털을 적게
    const a = Math.atan2(y + R * 1.25, x) + rnd(-0.2, 0.2), l = R * rnd(0.045, 0.075);
    fur.push({x, y, dx:Math.cos(a) * l, dy:Math.sin(a) * l, bx:0, by:0, w:rnd(2.5, 4)});
  }
  // 가장자리 털 뭉치 (실루엣이 복슬복슬)
  edge = [];
  for (let i = 0; i < 110; i++){
    const a = i / 110 * Math.PI * 2 + rnd(-0.02, 0.02), sn = Math.sin(a), x = Math.cos(a) * R * 1.06, y = sn * R * (sn > 0 ? 0.84 : 0.96);
    if (sn > 0.55) continue;
    const d = Math.atan2(y + R * 1.25, x) * 0.5 + a * 0.5, l = R * rnd(0.05, 0.085);
    edge.push({x, y, dx:Math.cos(d) * l, dy:Math.sin(d) * l, bx:0, by:0, w:rnd(5, 8)});
  }
}
function toScreen(x, y){
  const s = seal, rel = clamp((s.R * 0.9 - y) / (s.R * 1.9), 0, 1), br = 1 + Math.sin(performance.now() / 650) * 0.012;
  return [s.cx + x * (1 + s.sq * 0.6) + s.lean * s.R * 0.16 * rel + Math.sin(s.shake * 30) * s.shake * s.R * 0.12 * rel, s.cy + y * br * (1 - s.sq) + s.sq * s.R * 0.35];
}
function faceAt(dx, dy){ return toScreen(dx * seal.R, dy * seal.R); }
function mouthPos(){ return faceAt(0, 0.08); }
function inBody(px, py){
  const s = seal, x = (px - s.cx) / (s.R * 1.12), y = (py - s.cy) / (s.R * (py > s.cy ? 0.92 : 1.02));
  return x * x + y * y < 1.05;
}

/* ---------- 쓰다듬기 ---------- */
function rub(px, py, vx, vy){
  const s = seal, sp = Math.hypot(vx, vy); if (!sp) return;
  const rr = s.R * 0.5, lx = px - s.cx, ly = py - s.cy;
  for (const f of fur.concat(edge)){
    const [bx, by] = toScreen(f.x, f.y), d = Math.hypot(bx - px, by - py);
    if (d < rr){ const k = (1 - d / rr) ** 2 * 0.75; const L = Math.hypot(f.dx, f.dy) * 1.1; f.bx = clamp(f.bx + vx * k, -L, L); f.by = clamp(f.by + vy * k, -L, L); }
  }
  for (const o of outline){
    const d = Math.hypot(o.x - lx, o.y - ly);
    if (d < s.R * 0.75){ const k = (1 - d / (s.R * 0.75)) ** 2 * 0.22; o.vx += vx * k; o.vy += vy * k; }
  }
  // 털 결대로(머리 → 몸 아래쪽) 쓰다듬으면 더 좋아해요
  const ga = Math.atan2(ly + s.R * 1.25, lx), grain = (Math.cos(ga) * vx + Math.sin(ga) * vy) / sp;
  s.joy = clamp(s.joy + sp * 0.0011 * (grain > 0.2 ? 1.35 : grain < -0.4 ? 0.55 : 1), 0, 1);
  s.leanT = clamp(lx / s.R, -1, 1) * 0.9;
  stroke.run += sp; stroke.heart += sp;
  if (stroke.run > 70){
    stroke.run = 0; buzz(5);
    const n = st('pats', 0) + 1; ss('pats', n); stats();
    if (n % 100 === 0) say('벌써 ' + n + '번이나 쓰다듬어 줬어요 💙', 2400);
  }
  if (stroke.heart > 110 && s.joy > 0.3){ stroke.heart = 0; heart(px, py); }
  if (grain < -0.6 && sp > 18 && Math.random() < 0.02) say('털이 거꾸로 섰어요 😳', 1200);
  if (s.joy > 0.85 && Math.random() < 0.006) say(['꾸르르르…', '거기 거기!', '행복해 🦭', '스르르… 잠 와…'][Math.random() * 4 | 0], 1500);
}
function heart(x, y){ parts.push({k:'h', x, y, vx:rnd(-0.6, 0.6), vy:rnd(-2.2, -1.4), t:0, life:60, e:seal.joy > 0.8 ? ['💗','💙','✨'][Math.random() * 3 | 0] : ['💙','🤍'][Math.random() * 2 | 0]}); }
function crumbs(x, y, c){ for (let i = 0; i < 12; i++) parts.push({k:'c', x, y, vx:rnd(-2.5, 2.5), vy:rnd(-3, -0.5), t:0, life:rnd(30, 50), c:c[Math.random() * c.length | 0], r:rnd(2, 4.5)}); }
function sparkle(x, y){ for (let i = 0; i < 10; i++){ const a = rnd(0, 6.28); parts.push({k:'h', x, y, vx:Math.cos(a) * 2.4, vy:Math.sin(a) * 2.4 - 1, t:0, life:50, e:['✨','💛','⭐'][i % 3]}); } }

/* ---------- 간식 ---------- */
function eat(sn){
  const s = seal, [mx, my] = mouthPos();
  if (fullNow() >= FULL_MAX){
    s.shake = 1; chirp(false);
    say('배불러요… 대신 쓰다듬어 줘요 💙', 1800);
    parts.push({k:'h', x:mx, y:my, vx:rnd(-1, 1) * 3, vy:-1, t:0, life:40, e:sn.e, fall:1});
    return;
  }
  s.chomp = 1; s.mouth = 1; addFull();
  const n = st('snacks', 0) + 1; ss('snacks', n);
  const fav = st('snackBy', {}); fav[sn.id] = (fav[sn.id] || 0) + 1; ss('snackBy', fav);
  s.joy = clamp(s.joy + sn.joy, 0, 1);
  [0, 260, 520].forEach((d, i) => setTimeout(() => { crunch(); buzz(8); crumbs(mx, my + s.R * 0.05, sn.c); if (i === 2 && sn.id === 'waffle') sparkle(mx, my - s.R * 0.4); }, d));
  setTimeout(() => { chirp(true); say(sn.say[Math.random() * sn.say.length | 0], 1500); }, 700);
  stats();
  if (fullNow() >= FULL_MAX) setTimeout(() => say('배불러~ 이제 낮잠 자고 싶어요 😪', 1800), 2300);
}
function throwSnack(sn, fx, fy){
  const [mx, my] = mouthPos();
  drag = {sn, x:fx, y:fy, fly:{x0:fx, y0:fy, x1:mx, y1:my, t:0}};
}

/* ---------- 말풍선 · 숫자 ---------- */
function say(text, ms){
  const b = box && box.querySelector('.pr-say'); if (!b) return;
  b.textContent = text; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  clearTimeout(sayT); sayT = setTimeout(() => b.classList.remove('on'), ms || 1500);
}
function stats(){
  if (!box) return;
  const f = fullNow();
  box.querySelector('#prPats').textContent = st('pats', 0);
  box.querySelector('#prSnacks').textContent = st('snacks', 0);
  box.querySelector('#prFull').innerHTML = Array.from({length:FULL_MAX}, (_, i) => '<i class="' + (i < f ? 'on' : '') + '"></i>').join('');
  box.querySelector('.pr-tray').classList.toggle('full', f >= FULL_MAX);
}

/* ---------- 그리기 ---------- */
function frame(){
  raf = requestAnimationFrame(frame);
  const now = performance.now(), s = seal, c = cx2, R = s.R;
  // 상태 업데이트
  const TL = (window.WF && WF.tilt) || {x:0, y:0}; s.tx = (s.tx || 0) + (TL.x - (s.tx || 0)) * 0.1; s.ty = (s.ty || 0) + (TL.y - (s.ty || 0)) * 0.1;
  const lm = Math.hypot(s.tx, s.ty), ldx = lm > 0.02 ? -s.tx / lm : 0, ldy = lm > 0.02 ? -s.ty / lm : -1, lk = Math.min(1, lm);
  if (!stroke) s.joy = Math.max(0, s.joy - 0.0012);
  s.lean += ((stroke ? s.leanT : 0) - s.lean) * 0.08;
  s.sq += ((stroke ? 0.035 : 0) - s.sq) * 0.15;
  s.shake = Math.max(0, s.shake - 0.025);
  let closeT = stroke && s.joy > 0.12 ? clamp(0.45 + s.joy, 0, 1) : (s.joy > 0.92 ? 0.7 : 0);
  if (now > s.nextBlink){ s.blink = 1; s.nextBlink = now + rnd(2200, 5000); }
  s.blink = Math.max(0, s.blink - 0.12);
  s.close += (Math.max(closeT, s.blink > 0.3 ? 1 : 0) - s.close) * 0.25;
  // 눈이 손가락이나 간식을 따라가요
  const tgt = drag ? {x:drag.x, y:drag.y} : stroke ? null : box._ptr;
  const [ex, ey] = faceAt(0, -0.22);
  let lx = 0, ly = 0;
  if (tgt){ const dx = tgt.x - ex, dy = tgt.y - ey, d = Math.hypot(dx, dy) || 1; lx = dx / d * Math.min(1, d / R); ly = dy / d * Math.min(1, d / R); }
  s.look.x += (lx - s.look.x) * 0.15; s.look.y += (ly - s.look.y) * 0.15;
  // 간식이 가까워지면 입을 벌려요
  let mouthT = 0;
  if (drag){ const [mx, my] = mouthPos(), d = Math.hypot(drag.x - mx, drag.y - my); mouthT = clamp(1 - d / (R * 1.4), 0, 1) * (fullNow() >= FULL_MAX ? 0.2 : 1); }
  if (s.chomp > 0){ s.chomp = Math.max(0, s.chomp - 0.012); mouthT = Math.abs(Math.sin((1 - s.chomp) * Math.PI * 4.2)) * 0.8; }
  s.mouth += (mouthT - s.mouth) * 0.3;
  s.flap = s.joy > 0.75 || s.chomp > 0 ? s.flap + 0.32 : s.flap * 0.9;
  purr(stroke ? clamp(stroke.sp / 20, 0, 1) * (0.35 + 0.65 * s.joy) : s.joy > 0.85 ? 0.15 : 0);
  // 털 · 몸 스프링
  for (const f of fur){ f.bx *= 0.988; f.by *= 0.988; }
  for (const f of edge){ f.bx *= 0.94; f.by *= 0.94; }
  for (const o of outline){ o.vx += -o.ox * 0.14; o.vy += -o.oy * 0.14; o.vx *= 0.8; o.vy *= 0.8; o.ox += o.vx; o.oy += o.vy; }
  // 던진 간식
  if (drag && drag.fly){
    const F = drag.fly; F.t = Math.min(1, F.t + 0.04);
    const [mx, my] = mouthPos(); F.x1 = mx; F.y1 = my;
    drag.x = F.x0 + (F.x1 - F.x0) * F.t; drag.y = F.y0 + (F.y1 - F.y0) * F.t - Math.sin(F.t * Math.PI) * R * 0.9;
    if (F.t >= 1){ const sn = drag.sn; drag = null; eat(sn); }
  }

  // 배경
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#CFE6FF'); g.addColorStop(1, '#EEF6FF');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 0; i < 26; i++){ const x = (i * 97.3 + now * 0.012 * (1 + i % 3)) % W, y = (i * 61.7 + now * 0.03 * (1 + i % 2)) % H; c.beginPath(); c.arc(x, y, 1.5 + i % 3, 0, 6.28); c.fill(); }
  // 얼음
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(s.cx, s.cy + R * 0.95, R * 1.75, R * 0.36, 0, 0, 6.28); c.fill();
  c.fillStyle = '#D9EAFB'; c.beginPath(); c.ellipse(s.cx, s.cy + R * 1.02, R * 1.75, R * 0.3, 0, 0, Math.PI); c.fill();
  c.fillStyle = 'rgba(80,120,170,.16)'; c.beginPath(); c.ellipse(s.cx, s.cy + R * 0.86, R * 1.15 * (1 + s.sq), R * 0.16, 0, 0, 6.28); c.fill();

  // 앞 지느러미 (몸 뒤)
  const fl = Math.sin(s.flap) * 0.35;
  for (const sd of [-1, 1]){
    const [fx, fy] = toScreen(sd * R * 0.92, R * 0.55);
    c.save(); c.translate(fx, fy); c.rotate(sd * (0.7 + fl * sd)); c.fillStyle = '#EEF3F8'; c.strokeStyle = '#D6E1EC'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(0, 0, R * 0.13, R * 0.27, 0, 0, 6.28); c.fill(); c.stroke();
    c.strokeStyle = '#C8D4E0'; c.lineWidth = 1.5; for (const k of [-0.06, 0, 0.06]){ c.beginPath(); c.moveTo(k * R, R * 0.22); c.lineTo(k * R * 1.4, R * 0.31); c.stroke(); }
    c.restore();
  }
  // 복슬복슬 가장자리
  c.lineCap = 'round';
  for (const f of edge){ const [x0, y0] = toScreen(f.x, f.y); c.strokeStyle = '#DDE7F1'; c.lineWidth = f.w + 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + f.dx + f.bx, y0 + f.dy + f.by); c.stroke(); }
  for (const f of edge){ const [x0, y0] = toScreen(f.x, f.y); c.strokeStyle = '#FAFCFE'; c.lineWidth = f.w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + (f.dx + f.bx) * 0.92, y0 + (f.dy + f.by) * 0.92); c.stroke(); }
  // 몸
  const P = outline.map(o => toScreen(o.x + o.ox, o.y + o.oy));
  c.beginPath();
  for (let i = 0; i < P.length; i++){ const a = P[i], b = P[(i + 1) % P.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) c.moveTo(m[0], m[1]); else c.quadraticCurveTo(a[0], a[1], m[0], m[1]); }
  c.quadraticCurveTo(P[0][0], P[0][1], (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2);
  c.closePath();
  const [gx, gy] = toScreen(-R * (0.25 + s.tx * 0.55), -R * (0.35 + s.ty * 0.5));
  const bg = c.createRadialGradient(gx, gy, R * 0.1, s.cx, s.cy, R * 1.25); bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(0.7, '#F7FAFD'); bg.addColorStop(1, '#DCE7F2');
  c.fillStyle = bg; c.fill();
  
  // 털
  c.save(); c.clip(); c.lineCap = 'round';
  // 털 한 올: 그림자 + 윤기. 쓸린 털은 결이 바뀌어 반짝여서 손가락 자국이 남아요
  for (const f of fur){
    const [x0, y0] = toScreen(f.x, f.y), L = Math.hypot(f.dx, f.dy), bm = Math.min(1, Math.hypot(f.bx, f.by) / L);
    const x1 = x0 + f.dx + f.bx, y1 = y0 + f.dy + f.by, sh = ((f.dx + f.bx) * ldx + (f.dy + f.by) * ldy) / (L * 1.2) * lk;
    c.strokeStyle = 'rgba(150,176,204,' + (0.07 + bm * 0.16 + Math.max(0, -sh) * 0.14).toFixed(2) + ')'; c.lineWidth = f.w + 1;
    c.beginPath(); c.moveTo(x0, y0 + 1); c.quadraticCurveTo(x0 + f.dx * 0.5, y0 + f.dy * 0.5 + 1, x1, y1 + 1); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,' + Math.min(1, 0.4 + bm * 0.6 + Math.max(0, sh) * 0.5).toFixed(2) + ')'; c.lineWidth = f.w * 0.7;
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + f.dx * 0.5, y0 + f.dy * 0.5, x1, y1); c.stroke();
  }
  // 기울기에 따라 빛이 들어오는 쪽은 밝게, 반대쪽은 그늘지게
  { const lg = c.createLinearGradient(s.cx - ldx * R * 1.2, s.cy - ldy * R * 1.2, s.cx + ldx * R * 1.2, s.cy + ldy * R * 1.2);
    lg.addColorStop(0, 'rgba(110,145,190,' + (0.1 + lk * 0.14).toFixed(2) + ')'); lg.addColorStop(0.55, 'rgba(110,145,190,0)'); lg.addColorStop(1, 'rgba(255,255,255,' + (0.15 + lk * 0.35).toFixed(2) + ')');
    c.fillStyle = lg; c.fillRect(s.cx - R * 1.4, s.cy - R * 1.4, R * 2.8, R * 2.8);
    const [hx, hy] = toScreen(-R * (0.2 + s.tx * 0.6), -R * (0.55 + s.ty * 0.45));
    const hg = c.createRadialGradient(hx, hy, 0, hx, hy, R * 0.55); hg.addColorStop(0, 'rgba(255,255,255,' + (0.35 + lk * 0.4).toFixed(2) + ')'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hg; c.fillRect(hx - R, hy - R, R * 2, R * 2); }
  // 손가락 자국 (쓸린 자리 그림자)
  if (stroke){ const rg = c.createRadialGradient(stroke.x, stroke.y, 0, stroke.x, stroke.y, R * 0.35); rg.addColorStop(0, 'rgba(120,150,185,.18)'); rg.addColorStop(1, 'rgba(120,150,185,0)'); c.fillStyle = rg; c.fillRect(stroke.x - R, stroke.y - R, R * 2, R * 2); }
  c.restore();

  // 볼 빨개짐
  for (const sd of [-1, 1]){ const [bx, by] = faceAt(sd * 0.5, -0.02); c.fillStyle = 'rgba(255,140,170,' + (0.22 + s.joy * 0.55).toFixed(2) + ')'; c.beginPath(); c.ellipse(bx, by, R * 0.13, R * 0.075, 0, 0, 6.28); c.fill(); }
  // 눈
  for (const sd of [-1, 1]){
    const [x, y] = faceAt(sd * 0.34, -0.22), rx = R * 0.135, ry = R * 0.155;
    if (s.close > 0.82){
      c.strokeStyle = '#1E2430'; c.lineWidth = R * 0.04; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - rx, y + ry * 0.15); c.quadraticCurveTo(x, y - ry * 0.95, x + rx, y + ry * 0.15); c.stroke();
    } else {
      c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 6.28); c.clip();
      c.fillStyle = '#1E2430'; c.fillRect(x - rx, y - ry, rx * 2, ry * 2);
      const px = x + s.look.x * rx * 0.3 - s.tx * rx * 0.25, py = y + s.look.y * ry * 0.3 - s.ty * ry * 0.2;
      c.fillStyle = '#fff'; c.beginPath(); c.arc(px + rx * 0.32, py - ry * 0.38, rx * 0.36, 0, 6.28); c.fill();
      c.beginPath(); c.arc(px - rx * 0.3, py + ry * 0.4, rx * 0.15, 0, 6.28); c.fill();
      if (s.close > 0.02){ c.fillStyle = '#F5F8FC'; c.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, (ry * 2 + 2) * s.close); c.strokeStyle = '#1E2430'; c.lineWidth = R * 0.03; c.beginPath(); c.moveTo(x - rx, y - ry + ry * 2 * s.close); c.lineTo(x + rx, y - ry + ry * 2 * s.close); c.stroke(); }
      c.restore();
    }
  }
  // 코 · 입
  const [nx, ny] = faceAt(0, -0.03);
  if (s.mouth > 0.05){ const [mx, my] = faceAt(0, 0.1); c.fillStyle = '#7A2B3D'; c.beginPath(); c.ellipse(mx, my, R * (0.08 + s.mouth * 0.06), R * s.mouth * 0.13, 0, 0, 6.28); c.fill(); c.fillStyle = '#FF7E9A'; c.beginPath(); c.ellipse(mx, my + R * s.mouth * 0.06, R * 0.06, R * s.mouth * 0.05, 0, 0, 6.28); c.fill(); }
  c.strokeStyle = '#1E2430'; c.lineWidth = R * 0.028; c.lineCap = 'round';
  c.beginPath(); c.moveTo(nx, ny + R * 0.05); c.lineTo(nx, ny + R * 0.09);
  c.moveTo(nx, ny + R * 0.09); c.quadraticCurveTo(nx - R * 0.06, ny + R * 0.15 + s.joy * R * 0.02, nx - R * 0.12, ny + R * 0.1);
  c.moveTo(nx, ny + R * 0.09); c.quadraticCurveTo(nx + R * 0.06, ny + R * 0.15 + s.joy * R * 0.02, nx + R * 0.12, ny + R * 0.1); c.stroke();
  c.fillStyle = '#1E2430'; c.beginPath(); c.ellipse(nx, ny, R * 0.075, R * 0.05, 0, 0, 6.28); c.fill();
  c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(nx - R * (0.02 + s.tx * 0.025), ny - R * (0.015 + s.ty * 0.01), R * 0.025, R * 0.012, 0, 0, 6.28); c.fill();
  c.fillStyle = '#AFC0D1'; for (const [dx, dy] of [[-0.2, 0.04], [-0.26, 0.0], [0.2, 0.04], [0.26, 0.0]]){ const [wx, wy] = faceAt(dx, dy); c.beginPath(); c.arc(wx, wy, R * 0.018, 0, 6.28); c.fill(); }

  // 파티클
  c.textAlign = 'center'; c.textBaseline = 'middle';
  parts = parts.filter(p => p.t < p.life);
  for (const p of parts){
    p.t++; p.x += p.vx; p.y += p.vy;
    if (p.k === 'c'){ p.vy += 0.18; c.globalAlpha = 1 - p.t / p.life; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.28); c.fill(); }
    else { if (p.fall) p.vy += 0.25; else p.vy *= 0.98; c.globalAlpha = 1 - p.t / p.life; c.font = (R * 0.2) + 'px Tossface, sans-serif'; c.fillText(p.e, p.x, p.y); }
  }
  c.globalAlpha = 1;
  // 들고 있는 간식
  if (drag){ c.font = (R * 0.34) + 'px Tossface, sans-serif'; c.save(); c.translate(drag.x, drag.y); c.rotate(Math.sin(now / 120) * 0.12); c.fillText(drag.sn.e, 0, 0); c.restore(); }

  // 말풍선 위치
  const sb = box.querySelector('.pr-say'); if (sb){ const [hx, hy] = toScreen(0, -R * 1.02); sb.style.left = hx + 'px'; sb.style.top = hy + 'px'; }
  if (Math.random() < 0.02) ss('petJoy', +s.joy.toFixed(2));
}

/* ---------- 입력 ---------- */
function pos(e){ const r = cv.getBoundingClientRect(); return {x:e.clientX - r.left, y:e.clientY - r.top}; }
function down(e){
  audio();
  const p = pos(e);
  if (!inBody(p.x, p.y)) return;
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
  stroke = {id:e.pointerId, x:p.x, y:p.y, run:0, heart:0, sp:0, moved:0}; buzz(6);
  if (!hinted){ hinted = true; box.querySelector('.pr-hint').classList.add('off'); }
}
function move(e){
  const p = pos(e); box._ptr = p;
  if (drag && drag.id === e.pointerId && !drag.fly){ drag.x = p.x; drag.y = p.y; return; }
  if (!stroke || e.pointerId !== stroke.id) return;
  const vx = p.x - stroke.x, vy = p.y - stroke.y;
  stroke.sp = stroke.sp * 0.6 + Math.hypot(vx, vy) * 0.4; stroke.moved += Math.hypot(vx, vy);
  rub(p.x, p.y, vx, vy); stroke.x = p.x; stroke.y = p.y;
}
function up(e){
  if (drag && drag.id === e.pointerId && !drag.fly){
    const [mx, my] = mouthPos(), d = Math.hypot(drag.x - mx, drag.y - my), sn = drag.sn;
    if (d < seal.R * 0.6){ drag = null; buzz(12); eat(sn); }
    else if (drag.moved < 12){ throwSnack(sn, drag.x, drag.y); }
    else { parts.push({k:'h', x:drag.x, y:drag.y, vx:0, vy:0, t:0, life:30, e:sn.e, fall:1}); drag = null; say('입에 쏙 넣어 줘요!', 1200); }
    return;
  }
  if (!stroke || (e && e.pointerId !== stroke.id)) return;
  if (stroke.moved < 6){ seal.sq = 0.08; chirp(true); say(['쓱쓱 문질러 줘요!', '꾹?', '헤헤'][Math.random() * 3 | 0], 1100); buzz(10); }
  stroke = null;
}
function trayDown(e){
  const b = e.target.closest('[data-sn]'); if (!b) return;
  e.preventDefault(); audio();
  const sn = SNACKS.find(x => x.id === b.dataset.sn), p = pos(e);
  drag = {sn, id:e.pointerId, x:p.x, y:p.y, sx:p.x, sy:p.y, moved:0}; buzz(6);
  try { box.setPointerCapture(e.pointerId); } catch (x) {}
  if (!hinted){ hinted = true; box.querySelector('.pr-hint').classList.add('off'); }
}
function boxMove(e){ if (drag && drag.id === e.pointerId && !drag.fly){ const p = pos(e); drag.moved = Math.max(drag.moved, Math.hypot(p.x - drag.sx, p.y - drag.sy)); drag.x = p.x; drag.y = p.y; } }

function resize(){
  const r = box.querySelector('.pr-stage').getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
  cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const keep = seal && seal.joy; build(); if (keep) seal.joy = keep;
}
function open(opts){
  OPTS = Object.assign({sound:() => true, onClose:() => {}}, opts || {});
  close(true);
  box = document.createElement('div'); box.id = 'petroom';
  box.innerHTML = '<div class="gm-top"><button class="x" data-p="close" aria-label="닫기">✕</button><div class="pr-title"><b>물범이랑 놀기</b><small>쓰담 <span id="prPats">0</span> · 간식 <span id="prSnacks">0</span></small></div><div class="pr-full" title="배부름"><span>배부름</span><span id="prFull"></span></div></div>' +
    '<div class="pr-stage"><canvas></canvas><span class="pr-say"></span><p class="pr-hint">손가락으로 물범을 <b>천천히 쓱쓱</b> 쓰다듬어 보세요<br><small>머리에서 꼬리 쪽으로, 털 결 따라 쓰다듬으면 더 좋아해요</small></p></div>' +
    '<div class="pr-tray"><p>간식 주기 · 끌어서 입에 쏙 (톡 누르면 던져 줘요)</p><div class="pr-snacks">' +
    SNACKS.map(s => '<button data-sn="' + s.id + '"><span class="te">' + s.e + '</span><small>' + s.n + '</small></button>').join('') + '</div></div>';
  document.body.appendChild(box); document.body.classList.add('gm-lock');
  cv = box.querySelector('canvas'); cx2 = cv.getContext('2d');
  resize(); stats();
  cv.addEventListener('pointerdown', down);
  box.addEventListener('pointermove', move); box.addEventListener('pointermove', boxMove);
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.querySelector('.pr-tray').addEventListener('pointerdown', trayDown);
  box.addEventListener('click', e => { if (e.target.closest('[data-p=close]')) close(); });
  window.addEventListener('resize', resize);
  T0 = performance.now(); raf = requestAnimationFrame(frame);
  setTimeout(() => say(fullNow() >= FULL_MAX ? '아직 배불러요… 쓰다듬어 줄래요?' : '안녕! 놀러 왔어요? 🦭', 1600), 400);
}
function close(silent){
  cancelAnimationFrame(raf); raf = 0;
  if (purrG && ac) purrG.gain.setTargetAtTime(0, ac.currentTime, 0.05);
  window.removeEventListener('resize', resize);
  if (box){ box.remove(); box = null; document.body.classList.remove('gm-lock'); stroke = null; drag = null; parts = []; if (!silent) OPTS.onClose(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && purrG && ac) purrG.gain.setTargetAtTime(0, ac.currentTime, 0.05); });
window.WFPet = {open, close, isOpen:() => !!box};
})();

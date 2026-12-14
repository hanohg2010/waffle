/* 기다리는 동안 미니게임 3종 – 와플 받기 · 와플 쌓기 · 물범 점프
   손가락이 물범을 가리지 않도록, 조작은 화면 아래의 긴 막대에서 해요.
   기록은 이 폰에 최고 점수로 남고, 게임마다 '오늘의 1등' 랭킹에 올라가요. */
(function (g) {
'use strict';
const {$, esc, store, beep, buzz, Data} = g.WF;
const EMO = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
let G = null, OPTS = {};
const seal = new Image(); seal.src = 'seal.svg';
const best = id => store.get('gbest.' + id, id === 'catch' ? store.get('gbest', 0) : 0);

/* ================= 게임 1: 와플 받기 ================= */
const ITEMS = [{e:'🧇', pts:1, w:60}, {e:'🍓', pts:3, w:12}, {e:'🍫', pts:2, w:16}, {e:'🐟', pts:5, w:4}, {e:'🧊', pts:0, w:18, bad:true}];
const WSUM = ITEMS.reduce((s, i) => s + i.w, 0);
const CATCH = {
  id:'catch', name:'와플 받기', ico:'🧇', pad:'slide', padText:'◀  막대를 밀어서 물범 움직이기  ▶',
  desc:'아래 막대를 좌우로 밀어 물범이 떨어지는 간식을 받게 해요.',
  rules:'<li><span>🧇</span>+1</li><li><span>🍫</span>+2</li><li><span>🍓</span>+3</li><li><span>🐟</span>+5</li><li class="bad"><span>🧊</span>목숨 −1</li>',
  lives:3,
  init(G){ Object.assign(G, {items:[], x:0.5, tx:0.5, spawn:0.6, combo:0}); },
  pad(G, f){ G.tx = Math.max(0.06, Math.min(0.94, f)); },
  key(G, k){ if (k === 'ArrowLeft') G.tx = Math.max(0.06, G.tx - 0.1); if (k === 'ArrowRight') G.tx = Math.min(0.94, G.tx + 0.1); },
  step(G, dt){
    const lv = Math.min(12, Math.floor(G.t / 8));
    G.x += (G.tx - G.x) * Math.min(1, dt * 16);
    if ((G.spawn -= dt) <= 0){
      let r = Math.random() * (WSUM + lv * 4), it = ITEMS[4];
      if (r <= WSUM) for (const x of ITEMS){ if ((r -= x.w) <= 0){ it = x; break; } }
      G.items.push({it, x:0.08 + Math.random() * 0.84, y:-G.u, v:(140 + lv * 22 + Math.random() * 60) * (G.h / 700), r:Math.random() * 6});
      G.spawn = Math.max(0.32, 0.95 - lv * 0.055) * (0.7 + Math.random() * 0.6);
    }
    const sx = G.x * G.w, sy = G.h - G.u * 1.1;
    for (let i = G.items.length - 1; i >= 0; i--){
      const o = G.items[i]; o.y += o.v * dt; o.r += dt;
      if (o.y > sy - G.u * 0.7 && o.y < sy + G.u * 0.2 && Math.abs(o.x * G.w - sx) < G.u * 1.05){
        G.items.splice(i, 1);
        if (o.it.bad){ G.combo = 0; hit('앗 차가워!', sx, sy - G.u); if (G.lives <= 0) return over(); }
        else { G.combo++; const b = G.combo >= 10 ? 2 : 1; add(o.it.pts * b, sx, sy - G.u, b > 1 ? ' 콤보!' : ''); }
      } else if (o.y > G.h + G.u){ G.items.splice(i, 1); if (!o.it.bad) G.combo = 0; }
    }
  },
  draw(G, c){
    sky(G, c); floor(G, c, G.h - G.u * 0.35);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = Math.round(G.u * 0.82) + 'px ' + EMO;
    G.items.forEach(o => { c.save(); c.translate(o.x * G.w, o.y); c.rotate(Math.sin(o.r) * 0.3); c.fillText(o.it.e, 0, 0); c.restore(); });
    drawSeal(c, G.x * G.w, G.h - G.u * 1.1, G.u * 1.7, (G.tx - G.x) * 1.2);
  }
};

/* ================= 게임 2: 와플 쌓기 ================= */
const STACK = {
  id:'stack', name:'와플 쌓기', ico:'🥞', pad:'tap', padText:'👆  여기를 눌러 와플 놓기',
  desc:'좌우로 움직이는 와플을 딱 맞을 때 놓아요. 삐져나온 부분은 잘려요.',
  rules:'<li><span>🧇</span>한 층 +1</li><li><span>✨</span>딱 맞으면 퍼펙트 +2</li><li class="bad"><span>💥</span>못 올리면 끝</li>',
  lives:0,
  init(G){
    const W = G.w * 0.56, H = Math.max(26, G.u * 0.62);
    Object.assign(G, {lay:[{x:(G.w - W) / 2, w:W}], cur:null, LH:H, cam:0, camT:0, cut:[], dir:1, perfect:0});
    newLayer(G);
  },
  pad(G, f, down){ if (down) dropLayer(G); },
  key(G, k){ if (k === ' ' || k === 'Enter' || k === 'ArrowDown') dropLayer(G); },
  step(G, dt){
    const c = G.cur; if (!c) return;
    const sp = (G.w * 0.42 + G.score * G.w * 0.022) * dt;
    c.x += sp * G.dir;
    if (c.x + c.w > G.w + c.w * 0.15){ G.dir = -1; } if (c.x < -c.w * 0.15){ G.dir = 1; }
    G.cam += (G.camT - G.cam) * Math.min(1, dt * 6);
    G.cut.forEach(p => { p.vy += 1400 * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }); G.cut = G.cut.filter(p => p.y < G.h + 200 + G.cam);
  },
  draw(G, c){
    sky(G, c);
    const base = G.h - G.u * 0.9 + G.cam;
    floor(G, c, base + G.LH * 0.2);
    G.lay.forEach((l, i) => waffleBar(c, l.x, base - (i + 1) * G.LH, l.w, G.LH, i));
    if (G.cur) waffleBar(c, G.cur.x, base - (G.lay.length + 1) * G.LH, G.cur.w, G.LH, G.lay.length, true);
    G.cut.forEach(p => { c.save(); c.translate(p.x + p.w / 2, p.y + G.LH / 2); c.rotate(p.rot); waffleBar(c, -p.w / 2, -G.LH / 2, p.w, G.LH, p.i); c.restore(); });
    drawSeal(c, G.w * 0.86, base - G.u * 0.4, G.u * 1.25, Math.sin(G.t * 3) * 0.08);
  }
};
function newLayer(G){ const top = G.lay[G.lay.length - 1]; G.dir = Math.random() < .5 ? 1 : -1; G.cur = {x:G.dir > 0 ? -top.w * 0.1 : G.w - top.w * 0.9, w:top.w}; }
function dropLayer(G){
  if (!G.running || !G.cur) return;
  const top = G.lay[G.lay.length - 1], c = G.cur;
  const L = Math.max(c.x, top.x), R = Math.min(c.x + c.w, top.x + top.w), ov = R - L;
  const base = G.h - G.u * 0.9 + G.cam, y = base - (G.lay.length + 1) * G.LH;
  if (ov <= 2){ G.cut.push({x:c.x, y, w:c.w, i:G.lay.length, vy:0, rot:0, vr:(Math.random() - .5) * 4}); G.cur = null; beep([200, 140], 0.2); buzz(160); return over(); }
  if (Math.abs(c.x - top.x) < Math.max(4, G.w * 0.012)){ // 퍼펙트
    G.lay.push({x:top.x, w:top.w}); G.perfect++; add(3, top.x + top.w / 2, y, ' 퍼펙트!');
  } else {
    const keep = {x:L, w:ov}; G.lay.push(keep);
    const cutX = c.x < top.x ? c.x : R, cutW = c.w - ov;
    G.cut.push({x:cutX, y, w:cutW, i:G.lay.length - 1, vy:-80, rot:0, vr:(c.x < top.x ? -1 : 1) * (2 + Math.random() * 2)});
    add(1, L + ov / 2, y);
  }
  if (G.lay.length > 6) G.camT = (G.lay.length - 6) * G.LH;
  newLayer(G);
}
function waffleBar(c, x, y, w, h, i, live){
  if (w <= 0) return;
  const r = Math.min(10, h / 3), col = ['#F2B544', '#E9A93A', '#F5C25F'][i % 3];
  c.save(); rr(c, x, y, w, h - 3, r); c.fillStyle = col; c.fill();
  c.lineWidth = 2; c.strokeStyle = '#C98A1E'; c.stroke(); c.clip();
  c.strokeStyle = 'rgba(160,100,20,.55)'; c.lineWidth = 2;
  for (let gx = x + 12; gx < x + w; gx += 16){ c.beginPath(); c.moveTo(gx, y); c.lineTo(gx, y + h); c.stroke(); }
  c.beginPath(); c.moveTo(x, y + h / 2 - 1); c.lineTo(x + w, y + h / 2 - 1); c.stroke();
  if (i % 4 === 1){ c.fillStyle = 'rgba(120,60,20,.55)'; c.beginPath(); c.ellipse(x + w * 0.5, y + 3, w * 0.35, 4, 0, 0, Math.PI * 2); c.fill(); }
  if (i % 5 === 3){ c.font = Math.round(h * 0.7) + 'px ' + EMO; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🍓', x + w * 0.3, y + h * 0.45); }
  c.restore();
  if (live){ c.save(); c.globalAlpha = .18; c.fillStyle = '#2F7BEA'; c.fillRect(x, y + h, w, 4); c.restore(); }
}

/* ================= 게임 3: 물범 점프 ================= */
const JUMP = {
  id:'jump', name:'물범 점프', ico:'🦭', pad:'tap', padText:'👆  여기를 눌러 점프 (두 번 누르면 높이!)',
  desc:'얼음 위를 달리는 물범! 얼음덩어리를 뛰어넘고 와플을 모아요.',
  rules:'<li><span>🏃</span>달린 거리만큼 점수</li><li><span>🧇</span>+5</li><li class="bad"><span>🧊</span>부딪히면 끝</li>',
  lives:0,
  init(G){ Object.assign(G, {py:0, vy:0, jumps:0, obs:[], coins:[], next:1.2, dist:0, ground:G.h - G.u * 1.2, spd:G.w * 0.5}); },
  pad(G, f, down){ if (down) jumpNow(G); },
  key(G, k){ if (k === ' ' || k === 'ArrowUp' || k === 'Enter') jumpNow(G); },
  step(G, dt){
    G.spd = G.w * (0.5 + Math.min(0.7, G.t * 0.018));
    G.dist += G.spd * dt;
    const newScore = Math.floor(G.dist / (G.w * 0.25)) + G.bonus; if (newScore !== G.score){ G.score = newScore; hud(); }
    G.y = Math.max(0, (G.y || 0) + (G.v || 0) * dt);
    if (G.y <= 0){ G.y = 0; G.v = 0; G.jumps = 0; } else G.v -= 2600 * (G.h / 800) * dt;
    if ((G.next -= dt) <= 0){
      const hgt = G.u * (0.7 + Math.random() * (G.t > 20 ? 0.9 : 0.5)), wd = G.u * (0.7 + Math.random() * 0.5);
      G.obs.push({x:G.w + wd, w:wd, h:hgt});
      if (Math.random() < 0.55) G.coins.push({x:G.w + wd + G.u * (1.2 + Math.random()), y:G.u * (1.6 + Math.random() * 1.4)});
      G.next = (0.9 + Math.random() * 0.9) * Math.max(0.55, 1 - G.t * 0.012);
    }
    G.obs.forEach(o => { o.x -= G.spd * dt; }); G.obs = G.obs.filter(o => o.x > -o.w);
    G.coins.forEach(o => { o.x -= G.spd * dt; });
    const sx = G.w * 0.22, sr = G.u * 0.55, sy = G.y + sr * 0.9;
    for (const o of G.obs){
      if (sx + sr * 0.7 > o.x && sx - sr * 0.7 < o.x + o.w && sy - sr * 0.6 < o.h){ beep([220, 150], 0.2); buzz(180); return over(); }
    }
    for (let i = G.coins.length - 1; i >= 0; i--){
      const o = G.coins[i];
      if (Math.abs(o.x - sx) < G.u * 0.75 && Math.abs(o.y - sy) < G.u * 0.85){ G.coins.splice(i, 1); G.bonus += 5; add(0, sx, G.ground - sy - G.u, '+5'); }
      else if (o.x < -G.u) G.coins.splice(i, 1);
    }
  },
  draw(G, c){
    sky(G, c);
    const gr = G.ground, off = (G.dist || 0) % 60;
    floor(G, c, gr + G.u * 0.35, off);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    G.obs.forEach(o => { c.save(); rr(c, o.x, gr + G.u * 0.35 - o.h, o.w, o.h, 8); const gd = c.createLinearGradient(0, gr - o.h, 0, gr); gd.addColorStop(0, '#E8F6FF'); gd.addColorStop(1, '#9FD3FF'); c.fillStyle = gd; c.fill(); c.strokeStyle = '#6FB6F0'; c.lineWidth = 2; c.stroke(); c.restore(); });
    c.textBaseline = 'middle'; c.font = Math.round(G.u * 0.75) + 'px ' + EMO;
    G.coins.forEach(o => c.fillText('🧇', o.x, gr - o.y + G.u * 0.35));
    const s = G.u * 1.3, sy = gr + G.u * 0.35 - (G.y || 0) - s * 0.42;
    drawSeal(c, G.w * 0.22, sy, s, G.y > 0 ? -0.2 : Math.sin(G.t * 14) * 0.05);
  }
};
function jumpNow(G){ if (!G.running) return; if (G.jumps < 2){ G.v = G.h * (G.jumps ? 1.05 : 1.25); G.y = Math.max(G.y || 0, 0.01); G.jumps++; beep([660 + G.jumps * 120], 0.08); } }

const GAMES = [CATCH, STACK, JUMP];

/* ================= 공통 그리기 ================= */
function rr(c, x, y, w, h, r){ c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function sky(G, c){
  const s = c.createLinearGradient(0, 0, 0, G.h); s.addColorStop(0, '#D6EBFF'); s.addColorStop(1, '#F7FBFF');
  c.fillStyle = s; c.fillRect(0, 0, G.w, G.h);
  c.fillStyle = 'rgba(47,123,234,.06)';
  for (let x = 0; x < G.w; x += 26) c.fillRect(x, 0, 2, G.h);
  for (let y = 0; y < G.h; y += 26) c.fillRect(0, y, G.w, 2);
  c.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 0; i < 12; i++){ const x = (i * 97 + G.t * 12 * (1 + i % 3)) % G.w, y = (i * 61 + G.t * 26 * (1 + i % 2)) % G.h; c.beginPath(); c.arc(x, y, 2 + i % 3, 0, Math.PI * 2); c.fill(); }
}
function floor(G, c, y, off){
  c.fillStyle = '#FFFFFF'; c.fillRect(0, y, G.w, G.h - y);
  c.fillStyle = '#E3EFFB'; c.fillRect(0, y, G.w, 4);
  if (off != null){ c.fillStyle = '#D5E6F7'; for (let x = -off; x < G.w; x += 60) c.fillRect(x, y + 16, 26, 3); }
}
function drawSeal(c, x, y, s, rot){ c.save(); c.translate(x, y); c.rotate(rot || 0); if (seal.complete && seal.naturalWidth) c.drawImage(seal, -s / 2, -s / 2, s, s); c.restore(); }
function add(n, x, y, tag){ if (n){ G.score += n; } hud(); G.pops.push({text:(n ? '+' + n : '') + (tag || ''), x, y, t:0, c:tag && tag.trim() ? '#E08A00' : '#2F7BEA'}); beep([880 + Math.min(10, G.pops.length) * 30], 0.08); }
function hit(text, x, y){ G.lives--; hud(); G.pops.push({text, x, y, t:0, c:'#5AA9FF'}); beep([220, 160], 0.2); buzz(120); }

/* ================= 틀 (화면·조작 막대·결과) ================= */
function hub(opts){
  OPTS = opts || OPTS;
  shell();
  $('#gmOver').innerHTML = '<div class="gm-card gm-hub"><img src="seal.svg" alt="" width="72" height="72"><h2>물범 미니게임</h2><p>기다리는 동안 한 판! 게임마다 오늘의 1등이 전광판에 떠요.</p><div class="gm-list">' +
    GAMES.map(x => '<button class="gm-pick" data-g="pick" data-id="' + x.id + '"><span class="gm-pi"><span class="te">' + x.ico + '</span></span><span class="gm-pt"><b>' + x.name + '</b><small>' + x.desc + '</small></span><span class="gm-pb">' + (best(x.id) ? '최고 ' + best(x.id) : '새 게임') + '</span></button>').join('') + '</div>' +
    '<button class="btn lg ghost block" data-g="close">닫기</button></div>';
  $('#gmOver').classList.add('on'); G.mode = null; $('#gmPad').hidden = true; $('#gmHud').hidden = true;
}
function shell(){
  if (G) return;
  const box = document.createElement('div'); box.id = 'game'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '물범 미니게임');
  box.innerHTML = '<div class="gm-top"><button class="x" data-g="close" aria-label="게임 닫기">✕</button><button class="x gm-back" data-g="hub" aria-label="게임 목록">☰</button><div id="gmHud" class="gm-hud"><div class="gm-score"><b id="gmScore">0</b><span>점</span></div><div class="gm-lives" id="gmLives"></div></div></div>' +
    '<div class="gm-stage"><canvas id="gmCv"></canvas></div><div class="gm-pad" id="gmPad"><div class="gm-track"><i id="gmThumb"></i><span id="gmPadTx"></span></div></div><div class="gm-over" id="gmOver"></div>';
  document.body.appendChild(box); document.body.classList.add('gaming');
  const cv = $('#gmCv');
  G = {box, cv, c:cv.getContext('2d'), pops:[], score:0, lives:0, t:0, running:false, last:0, raf:0, dpr:Math.min(2, g.devicePixelRatio || 1), bonus:0};
  size(); g.addEventListener('resize', size);
  const pad = $('#gmPad');
  const frac = e => { const r = pad.getBoundingClientRect(); return Math.max(0, Math.min(1, ((e.touches ? e.touches[0].clientX : e.clientX) - r.left - 24) / (r.width - 48))); };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch(x){} G.drag = true; if (G.mode){ G.mode.pad(G, frac(e), true); thumb(frac(e)); } pad.classList.add('down'); });
  pad.addEventListener('pointermove', e => { if (G.drag && G.mode && G.mode.pad === CATCH.pad){ G.mode.pad(G, frac(e), false); thumb(frac(e)); } });
  const up = () => { G.drag = false; pad.classList.remove('down'); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  cv.addEventListener('pointerdown', e => { if (G.mode && G.mode.padKind === 'tap') G.mode.pad(G, 0, true); }); // 쌓기·점프는 화면을 눌러도 돼요
  G.key = e => { if (!G || !G.mode) return; if (e.key === 'Escape') return close(); if (!G.running && (e.key === ' ' || e.key === 'Enter') && G.overShown) return start(); G.mode.key(G, e.key); };
  g.addEventListener('keydown', G.key);
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (!b) return;
    const a = b.dataset.g;
    if (a === 'close') close();
    if (a === 'hub'){ G.running = false; hub(); }
    if (a === 'pick') pick(GAMES.find(x => x.id === b.dataset.id));
    if (a === 'again') start();
  });
  G.raf = requestAnimationFrame(loop);
}
function thumb(f){ const t = $('#gmThumb'); if (t) t.style.left = 'calc(24px + ' + (f * 100) + '% - ' + (f * 48) + 'px)'; }
function size(){
  if (!G) return;
  const r = G.cv.getBoundingClientRect();
  G.w = r.width; G.h = r.height; G.cv.width = Math.round(r.width * G.dpr); G.cv.height = Math.round(r.height * G.dpr);
  G.c.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  G.u = Math.max(34, Math.min(G.w / 7, G.h / 9, 64));
  if (G.mode && G.mode.id === 'jump') G.ground = G.h - G.u * 1.2;
}
function pick(m){
  G.mode = m; m.padKind = m.pad === CATCH.pad ? 'slide' : 'tap';
  $('#gmPad').hidden = false; $('#gmHud').hidden = false; $('#gmPadTx').textContent = m.padText;
  $('#gmPad').className = 'gm-pad ' + m.padKind; thumb(0.5);
  G.running = false; G.score = 0; G.t = 0; m.init(G);
  G.overShown = true;
  $('#gmOver').innerHTML = '<div class="gm-card"><span class="gm-pi big"><span class="te">' + m.ico + '</span></span><h2>' + m.name + '</h2><p>' + m.desc + '</p><ul class="gm-rule">' + m.rules + '</ul>' +
    '<p class="gm-best">내 최고 기록 <b>' + best(m.id) + '점</b></p><button class="btn lg block" data-g="again">시작하기</button><button class="btn ghost block" data-g="hub" style="margin-top:8px">다른 게임</button></div>';
  $('#gmOver').classList.add('on');
}
function start(){
  const m = G.mode; if (!m) return;
  Object.assign(G, {pops:[], score:0, lives:m.lives, t:0, running:true, overShown:false, bonus:0, y:0, v:0});
  size(); m.init(G); thumb(0.5);
  $('#gmOver').classList.remove('on'); hud();
  try { g.WF.unlockAudio(); } catch(e){}
}
function hud(){ const s = $('#gmScore'); if (s) s.textContent = G.score; const l = $('#gmLives'); if (l) l.textContent = G.mode && G.mode.lives ? '💙'.repeat(Math.max(0, G.lives)) + '🤍'.repeat(Math.max(0, G.mode.lives - G.lives)) : ''; }
function loop(ts){
  if (!G) return;
  const dt = Math.min(0.05, (ts - (G.last || ts)) / 1000); G.last = ts;
  if (G.mode){
    if (G.running){ G.t += dt; G.mode.step(G, dt); }
    G.pops = G.pops.filter(p => (p.t += dt) < 0.8);
    if (G.w){ G.mode.draw(G, G.c); drawPops(); }
  }
  G.raf = requestAnimationFrame(loop);
}
function drawPops(){
  const c = G.c; c.textAlign = 'center'; c.textBaseline = 'middle';
  G.pops.forEach(p => { c.globalAlpha = 1 - p.t / 0.8; c.fillStyle = p.c; c.font = '800 ' + Math.round(G.u * 0.42) + 'px "Pretendard Variable",sans-serif'; c.fillText(p.text, p.x, p.y - p.t * 60); c.globalAlpha = 1; });
}
async function over(){
  if (!G.running) return;
  G.running = false; G.overShown = true; buzz([200, 80, 200]);
  const m = G.mode, prev = best(m.id), nb = G.score > prev; if (nb) store.set('gbest.' + m.id, G.score);
  const name = OPTS.name ? OPTS.name() : '';
  setTimeout(async () => {
    if (!G) return;
    $('#gmOver').innerHTML = '<div class="gm-card"><p class="gm-sub">' + m.ico + ' ' + m.name + '</p><p class="gm-big">' + G.score + '<small>점</small></p>' + (nb && G.score ? '<p class="gm-new">🎉 내 최고 기록!</p>' : '<p class="gm-best">내 최고 기록 <b>' + best(m.id) + '점</b></p>') +
      '<div class="gm-rank" id="gmRank"><p class="gm-best">오늘의 1등 불러오는 중…</p></div><div class="gm-acts"><button class="btn lg ghost" data-g="hub">다른 게임</button><button class="btn lg" data-g="again">다시 하기</button></div></div>';
    $('#gmOver').classList.add('on');
    try {
      if (name && Data.saveScore) await Data.saveScore(m.id, OPTS.cid, {name, score:best(m.id)});
      const top = Data.topScores ? await Data.topScores(m.id, 10) : [];
      const el = $('#gmRank'); if (!el) return;
      el.innerHTML = '<h3>🏆 오늘의 ' + m.name + ' 랭킹</h3>' + (top.length ? '<ol>' + top.map((r, i) => '<li class="' + (r.id === OPTS.cid ? 'me' : '') + '"><span class="rk">' + (i < 3 ? ['🥇','🥈','🥉'][i] : i + 1) + '</span><span class="nm">' + esc(r.name) + '</span><b>' + r.score + '점</b></li>').join('') + '</ol>' : '<p class="gm-best">아직 기록이 없어요. 첫 1등이 되어 보세요!</p>') +
        (name ? '' : '<p class="gm-best">이름을 정하면 랭킹에 올라가요 (설정 → 내 이름)</p>');
    } catch(e){ const el = $('#gmRank'); if (el) el.innerHTML = '<p class="gm-best">랭킹은 지금 볼 수 없어요. 내 기록은 이 폰에 저장됐어요.</p>'; }
  }, m.id === 'stack' ? 700 : 250);
}
function close(){
  if (!G) return;
  cancelAnimationFrame(G.raf); g.removeEventListener('resize', size); g.removeEventListener('keydown', G.key);
  G.box.remove(); document.body.classList.remove('gaming'); G = null; const cb = OPTS.onClose; if (cb) cb();
}
g.WFGame = {open:hub, close, isOpen:() => !!G, best, list:GAMES.map(x => ({id:x.id, name:x.name, ico:x.ico}))};
})(window);

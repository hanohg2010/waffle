/* 기다리는 동안 미니게임: "물범의 와플 받기"
   물범을 좌우로 움직여 떨어지는 와플을 받아요. 얼음덩어리를 받으면 목숨이 줄어요.
   점수는 이 폰에 최고 기록으로 남고, 반 랭킹(오늘의 와플왕)에도 올라가요. */
(function (g) {
'use strict';
const {$, esc, store, beep, buzz, toast, Data} = g.WF;
const ITEMS = [
  {e:'🧇', pts:1, w:60},
  {e:'🍓', pts:3, w:12},
  {e:'🍫', pts:2, w:16},
  {e:'🐟', pts:5, w:4},
  {e:'🧊', pts:0, w:18, bad:true}
];
const WSUM = ITEMS.reduce((s, i) => s + i.w, 0);
let G = null;

function pickItem(level){
  let r = Math.random() * (WSUM + level * 4); // 갈수록 얼음이 조금씩 더 많이 나와요
  if (r > WSUM) return ITEMS[4];
  for (const it of ITEMS){ if ((r -= it.w) <= 0) return it; }
  return ITEMS[0];
}

function open(opts){
  if (G) return;
  opts = opts || {};
  const box = document.createElement('div'); box.id = 'game'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '와플 받기 게임');
  box.innerHTML = '<div class="gm-top"><button class="x" data-g="close" aria-label="게임 닫기">✕</button><div class="gm-score"><b id="gmScore">0</b><span>점</span></div><div class="gm-lives" id="gmLives">💙💙💙</div></div>' +
    '<canvas id="gmCv"></canvas><div class="gm-over" id="gmOver"></div>';
  document.body.appendChild(box); document.body.classList.add('gaming');
  const cv = $('#gmCv'), ctx = cv.getContext('2d');
  const seal = new Image(); seal.src = 'seal.svg';
  G = {box, cv, ctx, seal, opts, items:[], pops:[], x:0.5, tx:0.5, score:0, lives:3, t:0, spawn:0, level:0, running:false, last:0, combo:0, best:store.get('gbest', 0), raf:0, dpr:Math.min(2, g.devicePixelRatio || 1)};
  size(); g.addEventListener('resize', size);
  const move = e => { if (!G) return; const r = cv.getBoundingClientRect(); const px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; G.tx = Math.max(0.06, Math.min(0.94, px / r.width)); };
  cv.addEventListener('pointerdown', e => { move(e); if (!G.running && !G.overShown) start(); });
  cv.addEventListener('pointermove', move);
  cv.addEventListener('touchmove', e => { move(e); e.preventDefault(); }, {passive:false});
  G.key = e => { if (!G) return; if (e.key === 'ArrowLeft') G.tx = Math.max(0.06, G.tx - 0.12); if (e.key === 'ArrowRight') G.tx = Math.min(0.94, G.tx + 0.12); if (e.key === 'Escape') close(); if ((e.key === ' ' || e.key === 'Enter') && !G.running) start(); };
  g.addEventListener('keydown', G.key);
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (!b) return;
    if (b.dataset.g === 'close') close();
    if (b.dataset.g === 'again') start();
  });
  intro();
  G.raf = requestAnimationFrame(loop);
}
function size(){
  if (!G) return;
  const r = G.cv.getBoundingClientRect();
  G.w = r.width; G.h = r.height; G.cv.width = Math.round(r.width * G.dpr); G.cv.height = Math.round(r.height * G.dpr);
  G.ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  G.u = Math.min(G.w / 7, 64); // 아이템 크기
}
function intro(){
  G.overShown = true;
  $('#gmOver').innerHTML = '<div class="gm-card"><img src="seal.svg" alt="" width="84" height="84"><h2>물범의 와플 받기</h2><p>화면을 좌우로 움직여 물범이 간식을 받게 해 주세요!</p>' +
    '<ul class="gm-rule"><li><span>🧇</span>+1</li><li><span>🍫</span>+2</li><li><span>🍓</span>+3</li><li><span>🐟</span>+5</li><li class="bad"><span>🧊</span>목숨 −1</li></ul>' +
    '<p class="gm-best">내 최고 기록 <b>' + G.best + '점</b></p><button class="btn lg block" data-g="again">시작하기</button></div>';
  $('#gmOver').classList.add('on');
}
function start(){
  Object.assign(G, {items:[], pops:[], score:0, lives:3, t:0, spawn:0.6, level:0, running:true, combo:0, overShown:false});
  $('#gmOver').classList.remove('on'); hud();
  try { g.WF.unlockAudio(); } catch(e){}
}
function hud(){ const s = $('#gmScore'); if (s) s.textContent = G.score; const l = $('#gmLives'); if (l) l.textContent = '💙'.repeat(G.lives) + '🤍'.repeat(Math.max(0, 3 - G.lives)); }
function loop(ts){
  if (!G) return;
  const dt = Math.min(0.05, (ts - (G.last || ts)) / 1000); G.last = ts;
  if (G.running) step(dt);
  draw();
  G.raf = requestAnimationFrame(loop);
}
function step(dt){
  G.t += dt; G.level = Math.min(12, Math.floor(G.t / 8));
  G.x += (G.tx - G.x) * Math.min(1, dt * 14);
  G.spawn -= dt;
  if (G.spawn <= 0){
    const it = pickItem(G.level);
    G.items.push({it, x:0.08 + Math.random() * 0.84, y:-G.u, v:(140 + G.level * 22 + Math.random() * 60) * (G.h / 700), r:(Math.random() - .5) * 2});
    G.spawn = Math.max(0.32, 0.95 - G.level * 0.055) * (0.7 + Math.random() * 0.6);
  }
  const sx = G.x * G.w, sy = G.h - G.u * 1.25, catchW = G.u * 1.05;
  for (let i = G.items.length - 1; i >= 0; i--){
    const o = G.items[i]; o.y += o.v * dt; o.r += dt;
    if (o.y > sy - G.u * 0.6 && o.y < sy + G.u * 0.3 && Math.abs(o.x * G.w - sx) < catchW){
      G.items.splice(i, 1);
      if (o.it.bad){ G.lives--; G.combo = 0; pop('앗 차가워!', sx, sy - G.u, '#5AA9FF'); beep([220, 160], 0.2); buzz(120); if (G.lives <= 0) return over(); }
      else { G.combo++; const bonus = G.combo >= 10 ? 2 : 1; G.score += o.it.pts * bonus; pop('+' + o.it.pts * bonus + (bonus > 1 ? ' 콤보!' : ''), sx, sy - G.u, bonus > 1 ? '#F2A100' : '#2F7BEA'); beep([880 + Math.min(10, G.combo) * 40], 0.1); }
      hud(); continue;
    }
    if (o.y > G.h + G.u){ G.items.splice(i, 1); if (!o.it.bad) G.combo = 0; }
  }
  G.pops = G.pops.filter(p => (p.t += dt) < 0.8);
}
function pop(text, x, y, c){ G.pops.push({text, x, y, c, t:0}); }
function draw(){
  const {ctx, w, h, u} = G;
  ctx.clearRect(0, 0, w, h);
  // 바다와 얼음 바닥
  const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#DDEEFF'); sky.addColorStop(1, '#F7FBFF');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(47,123,234,.06)';
  for (let x = 0; x < w; x += 26) ctx.fillRect(x, 0, 2, h);
  for (let y = 0; y < h; y += 26) ctx.fillRect(0, y, w, 2);
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(w / 2, h + u * 0.2, w * 0.7, u * 1.1, 0, 0, Math.PI * 2); ctx.fill();
  // 떨어지는 간식
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = Math.round(u * 0.82) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  G.items.forEach(o => { ctx.save(); ctx.translate(o.x * w, o.y); ctx.rotate(Math.sin(o.r) * 0.3); ctx.fillText(o.it.e, 0, 0); ctx.restore(); });
  // 물범
  const sx = G.x * w, sy = h - u * 1.25, s = u * 1.7, tilt = (G.tx - G.x) * 1.2;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(tilt);
  if (G.seal.complete && G.seal.naturalWidth) ctx.drawImage(G.seal, -s / 2, -s / 2, s, s);
  ctx.restore();
  // 점수 글씨
  G.pops.forEach(p => { ctx.globalAlpha = 1 - p.t / 0.8; ctx.fillStyle = p.c; ctx.font = '800 ' + Math.round(u * 0.42) + 'px "Pretendard Variable",sans-serif'; ctx.fillText(p.text, p.x, p.y - p.t * 60); ctx.globalAlpha = 1; });
}
async function over(){
  G.running = false; G.overShown = true; buzz([200, 80, 200]);
  const newBest = G.score > G.best; if (newBest){ G.best = G.score; store.set('gbest', G.score); }
  const name = G.opts.name ? G.opts.name() : '';
  $('#gmOver').innerHTML = '<div class="gm-card"><p class="gm-big">' + G.score + '<small>점</small></p>' + (newBest && G.score ? '<p class="gm-new">🎉 내 최고 기록!</p>' : '<p class="gm-best">내 최고 기록 <b>' + G.best + '점</b></p>') +
    '<div class="gm-rank" id="gmRank"><p class="gm-best">오늘의 와플왕 불러오는 중…</p></div><div class="gm-acts"><button class="btn lg ghost" data-g="close">그만하기</button><button class="btn lg" data-g="again">다시 하기</button></div></div>';
  $('#gmOver').classList.add('on');
  try {
    if (name && Data.saveScore) await Data.saveScore(G.opts.cid, {name, score:G.best});
    const top = Data.topScores ? await Data.topScores(10) : [];
    const el = $('#gmRank'); if (!el) return;
    el.innerHTML = '<h3>🏆 오늘의 와플왕</h3>' + (top.length ? '<ol>' + top.map((r, i) => '<li class="' + (r.id === G.opts.cid ? 'me' : '') + '"><span class="rk">' + (i < 3 ? ['🥇','🥈','🥉'][i] : i + 1) + '</span><span class="nm">' + esc(r.name) + '</span><b>' + r.score + '점</b></li>').join('') + '</ol>' : '<p class="gm-best">아직 기록이 없어요. 첫 번째 와플왕이 되어 보세요!</p>') +
      (name ? '' : '<p class="gm-best">이름을 정하면 랭킹에 올라가요 (설정 → 내 이름)</p>');
  } catch(e){ const el = $('#gmRank'); if (el) el.innerHTML = '<p class="gm-best">랭킹은 지금 볼 수 없어요. 내 기록은 저장됐어요.</p>'; }
}
function close(){
  if (!G) return;
  cancelAnimationFrame(G.raf); g.removeEventListener('resize', size); g.removeEventListener('keydown', G.key);
  G.box.remove(); document.body.classList.remove('gaming'); const cb = G.opts.onClose; G = null; if (cb) cb();
}
g.WFGame = {open, close, isOpen:() => !!G, best:() => store.get('gbest', 0)};
})(window);

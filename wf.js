/* 와플가게 – 공통 코드 (데이터 계층, 계산, 소리, QR, 업데이트)
   1학년 5반 부스 전용 앱이에요.
   Firebase 설정은 저장소 맨 위의 config.js를 그대로 함께 써요. 데이터는 'waffle/' 아래에만 저장돼요. */
(function (g) {
'use strict';
const WV = '45';
/* 리허설 모드 (rehearsal.html 에서 여는 화면들, 주소에 ?reh=1): 오픈 전에도 줄서기·주문이 돼요.
   진짜 서버에는 아무것도 저장하지 않고, 이 브라우저 안에서만 화면끼리 이어져요. 오픈 시각이 되면 저절로 꺼져요. */
const REH = (() => { try { const on = new URLSearchParams(location.search).get('reh') === '1'; if (!on || Date.now() >= Date.parse('2026-12-28T08:00:00+09:00')) return false; return true; } catch(e){ return false; } })();
const SK = REH ? 'wfreh.' : 'wf.';
const CFG = Object.assign({firebase:null, masterPin:'0000'}, g.QUEUE_CONFIG || {});
// config.js 에 rehearsalLive:true 가 있으면(와플 전용 데이터베이스를 만든 뒤) 리허설도 여러 기기가 이어져요. 진짜 데이터와는 다른 칸(waffleReh)을 써요
const REH_LIVE = REH && !!CFG.rehearsalLive;
const ROOT = REH ? 'waffleReh' : 'waffle';

/* ---------- 유틸 ---------- */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const won = n => (Math.round(+n || 0)) === 0 ? '무료' : (Math.round(+n || 0)).toLocaleString('ko-KR') + '원';
const toList = v => Object.keys(v || {}).map(id => Object.assign({id}, v[id]));
const now = () => Date.now();

const BAD_NAME = ['시발','씨발','병신','지랄','새끼','존나','좆','섹스','꺼져','바보','멍청','똥','방귀','응가','익명','아무개','홍길동','테스트','test','관리자','운영자','대장','왕','킹','짱','천재'];

// 본명 확인: 한국 성으로 시작하고, 성 빼고 이름이 1~3글자
const SUR2 = '남궁 제갈 선우 황보 독고 사공 서문 동방 어금 망절 무본 장곡'.split(' ');
const SUR1 = '김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노하곽성차주우구민류나진지엄채원천방공현함변염여추도소석선설마길연위표명기반라왕금옥육인맹제모탁국어은편용예경봉사부가복태목형계피두감음빈동온호범좌팽승간상시갈단견당화창옹순빙종묵묘근낭내해판초궉리림륙려로';
const NICK = '우유 최강 하늘 사랑 바다 나비 왕자 공주 천재 최고 대박 김치 고구마 감자 고기 라면 치킨 피자 소주 맥주 하하 호호 히히 헤헤 노래 강아지 고양이 이름 성명 본명 학생 손님 사람 누구 비밀 모름 몰라'.split(' ');
function realNameErr(n){
  if (NICK.indexOf(n) >= 0) return '별명 말고 본명을 적어 주세요';
  const two = SUR2.find(s => n.indexOf(s) === 0);
  if (two){ if (n.length < 3 || n.length > 5) return '본명을 적어 주세요 (예: 남궁민수)'; return ''; }
  if (SUR1.indexOf(n[0]) < 0) return '성부터 적은 본명만 쓸 수 있어요 (예: 김민수)';
  if (n.length > 4) return '본명을 적어 주세요 (성 포함 2~4글자)';
  return '';
}
function checkName(raw){
  const n = String(raw == null ? '' : raw).trim();
  if (!n) return '이름을 입력해 주세요';
  if (/\s/.test(n)) return '띄어쓰기 없이 적어 주세요';
  if (!/^[가-힣]+$/.test(n)) return '한글 이름만 쓸 수 있어요';
  if (n.length < 2) return '이름은 2글자 이상이에요';
  if (n.length > 5) return '이름은 5글자까지예요';
  if (/^(.)\1+$/.test(n)) return '실제 이름을 적어 주세요';
  if (BAD_NAME.some(w => n.indexOf(w) >= 0)) return '실제 이름을 적어 주세요';
  const rn = realNameErr(n); if (rn) return rn;
  return '';
}
let toastT;
function toast(msg){
  let el = $('#toast');
  if (!el){ el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2800);
}
function cyrb53(str, seed){
  let h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0);
  for (let i = 0; i < str.length; i++){ const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
const hashPin = pin => String(cyrb53('waffle-pin:' + String(pin).trim()));
const store = {
  get(k, d){ try { const v = localStorage.getItem(SK + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(SK + k, JSON.stringify(v)); } catch(e){} },
  del(k){ try { localStorage.removeItem(SK + k); } catch(e){} }
};

/* ---------- 오픈 전 잠금 ---------- */
// 축제 당일 아침 8시(한국 시간) 전에는 손님 줄서기·키오스크 주문이 막혀요. Firebase 규칙도 같은 시각까지 새 번호표·주문을 거절해요.
const OPEN_AT = Date.parse('2026-12-28T08:00:00+09:00');
// 시험 운영(config.js 의 openUntil)까지는 잠그지 않아요
const TEST_UNTIL = Date.parse(CFG.openUntil || '') || 0;
const isPre = t => !REH && t < OPEN_AT && t >= TEST_UNTIL;
function untilOpen(){
  const ms = OPEN_AT - srvNow(); if (ms <= 0) return '';
  const day = n => new Date(n + 9 * 3600e3).toISOString().slice(0, 10);
  const dd = Math.round((Date.parse(day(OPEN_AT)) - Date.parse(day(srvNow()))) / 864e5);
  if (ms > 864e5) return 'D-' + dd;
  const s = Math.ceil(ms / 1000), p = n => String(n).padStart(2, '0');
  return p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60) + ' 남음';
}
// 오픈 하루 전부터는 초 단위로 줄어들어요: 화면의 .cd 칸을 1초마다 고쳐 써요
setInterval(() => { if (typeof document === 'undefined') return; const els = document.querySelectorAll('.cd'); if (!els.length) return; const t = untilOpen(); els.forEach(e => { if (e.textContent !== t) e.textContent = t; }); }, 1000);

const OPEN_TXT = '12월 28일 아침 8시에 열려요';

/* ---------- 기본값 ---------- */
const SHOP_DEFAULT = {
  name:'슈의 와플가게', cls:'1학년 5반', loc:'',
  status:'open',            // open 영업 중 · paused 잠시 멈춤 · closed 마감
  seatOpen:true,            // 자리 줄서기 받기
  orderOpen:true,           // 키오스크 주문 받기
  tables:4, avgMin:10,      // 테이블 수, 한 팀 평균 이용 시간(분)
  payCash:true, payBank:false, bank:'',
  payFirst:true,            // 결제 확인 뒤에 만들기
  notice:'',
  cookMin:3, cookSlots:2,   // 와플 한 판 굽는 시간(분), 한 번에 굽는 판 수 → 예상 시간 계산
  saleOn:false, sale:500,   // 타임세일: 메뉴마다 깎아 주는 금액(원)
  voice:true,               // 전광판 음성 호출
  reward:'토핑 하나 무료',    // 게임 1등 쿠폰 내용
  maxQty:2,                 // 한 번에 주문할 수 있는 와플 수
  gate:true                 // 오픈 전 잠금 (12/28 8시 전엔 손님 쪽 막기)
};
// 메뉴는 '슈의 와플' 하나, 토핑은 원하는 만큼 골라요 (값은 운영자 → 메뉴에서 바꿀 수 있어요)
const MENU_DEFAULT = [
  {name:'슈의 와플', emoji:'🧇', price:0, cat:'와플', desc:'갓 구운 와플에 사과잼이나 누텔라를 골라 얹어요 (무료)', sort:1, opts:[{n:'사과잼', p:0, g:1}, {n:'누텔라', p:0, g:1}, {n:'생크림 추가', p:0}, {n:'초코펜 추가', p:0}]}
];
// 토핑 고르기: g가 같은 토핑은 '그중 하나만' 고르고 꼭 하나는 골라야 해요 (예: 사과잼 / 누텔라)
function optToggle(m, picked, name){
  const o = (m.opts || []).find(x => x.n === name); if (!o) return picked;
  const has = picked.indexOf(name) >= 0;
  if (o.g){ const rest = picked.filter(n => { const x = m.opts.find(y => y.n === n); return !(x && x.g === o.g); }); return has ? rest : rest.concat(name); }
  return has ? picked.filter(n => n !== name) : picked.concat(name);
}
function optMissing(m, picked){
  const gs = []; (m.opts || []).forEach(o => { if (o.g && gs.indexOf(o.g) < 0) gs.push(o.g); });
  for (const g of gs){ if (!picked.some(n => { const x = m.opts.find(y => y.n === n); return x && x.g === g; })) return m.opts.filter(o => o.g === g).map(o => o.n).join('·') + ' 중 하나를 골라 주세요'; }
  return '';
}
const SEAT_ST = ['waiting','called','done','noshow','cancelled'];
const ORDER_ST = ['unpaid','cooking','ready','done','cancelled'];
const ORDER_TXT = {unpaid:'결제 대기', cooking:'만드는 중', ready:'나왔어요', done:'받아 감', cancelled:'취소됨'};
const NOSHOW_MIN = 5;

/* ---------- 계산 ---------- */
function derive(shop, menu, seats, orders){
  shop = Object.assign({}, SHOP_DEFAULT, shop || {});
  const bySeq = (a, b) => (a.no || 0) - (b.no || 0) || (a.createdAt || 0) - (b.createdAt || 0);
  const S = {waiting:[], called:[], done:[], all:seats.slice().sort(bySeq)};
  S.all.forEach(t => { if (t.status === 'waiting') S.waiting.push(t); else if (t.status === 'called') S.called.push(t); else if (t.status === 'done') S.done.push(t); });
  const O = {unpaid:[], cooking:[], ready:[], done:[], cancelled:[], all:orders.slice().sort(bySeq)};
  O.all.forEach(o => { (O[o.status] || O.cancelled).push(o); });
  const tables = Math.max(1, +shop.tables || 1), avg = Math.max(1, +shop.avgMin || 10);
  const waitFor = idx => Math.round(Math.ceil(idx / tables) * avg);
  const lastCalled = S.all.filter(t => t.calledAt).sort((a, b) => b.calledAt - a.calledAt)[0];
  const paid = O.all.filter(o => o.status !== 'cancelled' && o.paid);
  const sales = {total:paid.reduce((s, o) => s + (+o.total || 0), 0), orders:paid.length, items:{}};
  paid.forEach(o => (o.items || []).forEach(it => { sales.items[it.name] = (sales.items[it.name] || 0) + (+it.qty || 0); }));
  const cookCount = {};
  O.cooking.forEach(o => (o.items || []).forEach(it => { const k = it.name + (it.opts && it.opts.length ? ' (' + it.opts.join(', ') + ')' : ''); cookCount[k] = (cookCount[k] || 0) + (+it.qty || 0); }));
  const saleOff = shop.saleOn ? Math.max(0, +shop.sale || 0) : 0;
  const M = menu.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.name).localeCompare(String(b.name), 'ko')).map(m => Object.assign({}, m, {
    eff:Math.max(0, (+m.price || 0) - saleOff),                                   // 타임세일이 적용된 값
    out:!!m.soldOut || (m.stock != null && m.stock !== '' && +m.stock <= 0),       // 품절(직접 끔 또는 재고 0)
    low:m.stock != null && m.stock !== '' && +m.stock > 0 && +m.stock <= 10,       // 재고 10개 이하
    cook:m.cook != null ? !!m.cook : (m.cat || '') === '와플',                      // 굽는 메뉴인지 (예상 시간 계산)
    opts:Array.isArray(m.opts) ? m.opts : []
  }));
  const cookSet = {}; M.forEach(m => { cookSet[m.id] = m.cook; });
  const slots = Math.max(1, +shop.cookSlots || 1), cookMin = Math.max(0.5, +shop.cookMin || 3);
  const units = o => (o.items || []).reduce((s, it) => s + (cookSet[it.id] === false ? 0 : (cookSet[it.id] == null && !/와플/.test(it.name) ? 0 : (+it.qty || 0))), 0);
  // 주문 예상 시간: 앞에 있는 (결제 대기·만드는 중) 주문의 와플 수를 더해서 굽는 판 수로 나눠요
  const eta = o => {
    if (!o || o.status === 'ready' || o.status === 'done' || o.status === 'cancelled') return 0;
    let u = 0; for (const x of O.unpaid.concat(O.cooking).sort(bySeq)){ u += units(x); if (x.id === o.id) break; }
    if (!units(o)) return 1;
    return Math.max(1, Math.round(Math.ceil(u / slots) * cookMin));
  };
  const preOpen = isPre(srvNow());
  const etaNew = n => Math.max(1, Math.round(Math.ceil((O.unpaid.concat(O.cooking).reduce((s, x) => s + units(x), 0) + (n || 1)) / slots) * cookMin));
  return {
    shop, menu:M, eta, etaNew, saleOff,
    S, O, tables, avg, waitFor, waitMin:waitFor(S.waiting.length), nowNo:lastCalled ? lastCalled.no : null, sales, cookCount,
    preOpen, openIn:preOpen ? untilOpen() : '',
    seatOpen:!preOpen && shop.status === 'open' && shop.seatOpen !== false,
    orderOpen:!preOpen && shop.status === 'open' && shop.orderOpen !== false
  };
}
function seatAhead(d, t){ return d.S.waiting.findIndex(x => x.id === t.id); }

/* ---------- 데이터 계층 ---------- */
function loadScript(src){
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); });
}
function firebaseData(){
  let db = null; const R = p => db.ref(ROOT + (p ? '/' + p : ''));
  const TS = () => g.firebase.database.ServerValue.TIMESTAMP;
  return {
    mode:'firebase',
    async init(){
      if (!g.firebase){
        const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
        try { const h = new URL(CFG.firebase.databaseURL).origin; const l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; l.crossOrigin = ''; document.head.appendChild(l); } catch(e){}
        await loadScript(base + 'firebase-app-compat.js');
        await loadScript(base + 'firebase-database-compat.js');
      }
      if (!g.firebase.apps || !g.firebase.apps.length) g.firebase.initializeApp(CFG.firebase);
      db = g.firebase.database();
    },
    watch(cb, err){
      const r = R(); const f = s => { const v = s.val() || {}; cb({shop:v.shop || null, menu:toList(v.menu), seats:toList(v.seats), orders:toList(v.orders), scores:v.scores || {}, coupons:v.coupons || {}, reviews:toList(v.reviews), log:toList(v.log), pin:v.pin || null, hasPin:!!v.pin}); };
      r.on('value', f, err); return () => r.off('value', f);
    },
    onConnection(cb){ const r = db.ref('.info/connected'); const f = s => cb(!!s.val()); r.on('value', f); return () => r.off('value', f); },
    rest(on){ try { if (on) db.goOffline(); else db.goOnline(); } catch(e){} },
    async setShop(p){ await R('shop').update(p); },
    async saveMenu(id, data){ if (id){ await R('menu/' + id).update(data); return id; } const ref = R('menu').push(); await ref.set(data); return ref.key; },
    async delMenu(id){ await R('menu/' + id).remove(); },
    async seedMenu(list){ const up = {}; list.forEach(m => { up[R('menu').push().key] = m; }); await R('menu').update(up); },
    async getPin(){ const s = await R('pin').once('value'); return s.val(); },
    async setPin(h){ await R('pin').set(h); },
    async next(kind){ const r = await R('counters/' + kind).transaction(n => (n || 0) + 1); if (!r.committed) throw new Error('counter'); return r.snapshot.val(); },
    async addSeat(data){ const no = await this.next('seat'); const ref = R('seats').push(); await ref.set(Object.assign({}, data, {no, status:'waiting', createdAt:TS()})); return {id:ref.key, no}; },
    async addOrder(data){ const no = await this.next('order'); const ref = R('orders').push(); await ref.set(Object.assign({}, data, {no, createdAt:TS()})); return {id:ref.key, no}; },
    async upSeat(id, p){ await R('seats/' + id).update(p); },
    async upOrder(id, p){ await R('orders/' + id).update(p); },
    async reset(o){ const up = {seats:null, orders:null, counters:null, scores:null, coupons:null, reviews:null, log:null}; if (o && o.menu) up.menu = null; await R().update(up); },
    async takeStock(items){ // 재고가 정해진 메뉴만 줄여요. 모자라면 실패
      const need = {}; items.forEach(i => { need[i.id] = (need[i.id] || 0) + i.qty; });
      const done = [];
      for (const id of Object.keys(need)){
        const r = await R('menu/' + id + '/stock').transaction(cur => { if (cur == null || cur === '') return; if (+cur < need[id]) return; return +cur - need[id]; });
        if (r.snapshot.val() != null && r.snapshot.val() !== '' && !r.committed){ for (const d of done) await R('menu/' + d + '/stock').transaction(c => c == null ? c : +c + need[d]); throw new Error('stock'); }
        if (r.committed) done.push(id);
      }
    },
    async putStock(items){ const need = {}; items.forEach(i => { need[i.id] = (need[i.id] || 0) + i.qty; }); for (const id of Object.keys(need)) await R('menu/' + id + '/stock').transaction(c => (c == null || c === '') ? undefined : +c + need[id]); },
    async giveCoupon(id, d){ await R('coupons/' + id).set(Object.assign({}, d, {used:false, at:TS()})); },
    async useCoupon(id){ await R('coupons/' + id).update({used:true, usedAt:TS()}); },
    async addReview(id, d){ await R('reviews/' + id).set(Object.assign({}, d, {at:TS()})); },
    async addLog(d){ await R('log').push(Object.assign({}, d, {t:TS()})); },
    ts:TS,
    async saveScore(game, id, d){ if (!id) return; await R('scores/' + game + '/' + id).transaction(cur => (!cur || (+cur.score || 0) < d.score) ? {name:d.name, score:d.score, at:TS()} : (cur.name !== d.name ? Object.assign({}, cur, {name:d.name}) : undefined)); },
    async topScores(game, n){ const s = await R('scores/' + game).orderByChild('score').limitToLast(n).once('value'); return toList(s.val()).sort((a, b) => b.score - a.score || (a.at || 0) - (b.at || 0)); }
  };
}
function demoData(){
  const KEY = SK + 'demo.v2';
  let st = null, subs = [];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch(e){ return null; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch(e){} };
  const id = () => 'd' + Math.random().toString(36).slice(2, 9) + now().toString(36).slice(-3);
  const snap = () => ({shop:st.shop, menu:toList(st.menu), seats:toList(st.seats), orders:toList(st.orders), scores:st.scores || {}, coupons:st.coupons || {}, reviews:toList(st.reviews || {}), log:toList(st.log || {}), pin:st.pin || null, hasPin:!!st.pin});
  const emit = () => { save(); const s = snap(); subs.forEach(f => { try { f(s); } catch(e){ console.error(e); } }); };
  function init(){
    st = load();
    if (!st){
      st = {shop:Object.assign({}, SHOP_DEFAULT, {payBank:true, bank:'예시) 농협 000-0000-0000-00 김노와'}), menu:{}, seats:{}, orders:{}, counters:{}, pin:hashPin('1111')};
      MENU_DEFAULT.forEach(m => { st.menu[id()] = m; });
      save();
    }
    g.addEventListener('storage', e => { if (e.key === KEY){ st = load() || st; const s = snap(); subs.forEach(f => f(s)); } });
  }
  const sync = () => { st = load() || st; };
  return {
    mode:'demo', demoPin:'1111',
    async init(){ init(); },
    watch(cb){ subs.push(cb); setTimeout(() => cb(snap()), 0); return () => { subs = subs.filter(f => f !== cb); }; },
    onConnection(cb){ setTimeout(() => cb(true), 0); return () => {}; },
    rest(){},
    async setShop(p){ sync(); st.shop = Object.assign({}, st.shop, p); emit(); },
    async saveMenu(i, data){ sync(); i = i || id(); st.menu[i] = Object.assign({}, st.menu[i] || {}, data); emit(); return i; },
    async delMenu(i){ sync(); delete st.menu[i]; emit(); },
    async seedMenu(list){ sync(); list.forEach(m => { st.menu[id()] = m; }); emit(); },
    async getPin(){ sync(); return st.pin || null; },
    async setPin(h){ sync(); st.pin = h; emit(); },
    async next(kind){ sync(); st.counters[kind] = (st.counters[kind] || 0) + 1; save(); return st.counters[kind]; },
    async addSeat(data){ const no = await this.next('seat'); const i = id(); st.seats[i] = Object.assign({}, data, {no, status:'waiting', createdAt:now()}); emit(); return {id:i, no}; },
    async addOrder(data){ const no = await this.next('order'); const i = id(); st.orders[i] = Object.assign({}, data, {no, createdAt:now()}); emit(); return {id:i, no}; },
    async upSeat(i, p){ sync(); if (st.seats[i]) st.seats[i] = Object.assign({}, st.seats[i], p); emit(); },
    async upOrder(i, p){ sync(); if (st.orders[i]) st.orders[i] = Object.assign({}, st.orders[i], p); emit(); },
    async reset(o){ sync(); st.seats = {}; st.orders = {}; st.counters = {}; st.scores = {}; st.coupons = {}; st.reviews = {}; st.log = {}; if (o && o.menu) st.menu = {}; emit(); },
    async takeStock(items){ sync(); const need = {}; items.forEach(i => { need[i.id] = (need[i.id] || 0) + i.qty; });
      for (const id of Object.keys(need)){ const m = st.menu[id]; if (m && m.stock != null && m.stock !== '' && +m.stock < need[id]) throw new Error('stock'); }
      Object.keys(need).forEach(id => { const m = st.menu[id]; if (m && m.stock != null && m.stock !== '') m.stock = +m.stock - need[id]; }); emit(); },
    async putStock(items){ sync(); items.forEach(i => { const m = st.menu[i.id]; if (m && m.stock != null && m.stock !== '') m.stock = +m.stock + i.qty; }); emit(); },
    async giveCoupon(id, d){ sync(); st.coupons = st.coupons || {}; st.coupons[id] = Object.assign({}, d, {used:false, at:now()}); emit(); },
    async useCoupon(id){ sync(); if (st.coupons && st.coupons[id]){ st.coupons[id].used = true; st.coupons[id].usedAt = now(); } emit(); },
    async addLog(d){ sync(); st.log = st.log || {}; st.log[id()] = Object.assign({}, d, {t:now()}); const k = Object.keys(st.log); if (k.length > 200) delete st.log[k[0]]; emit(); },
    ts:now,
    async addReview(id, d){ sync(); st.reviews = st.reviews || {}; st.reviews[id] = Object.assign({}, d, {at:now()}); emit(); },
    async saveScore(game, id, d){ if (!id) return; sync(); st.scores = st.scores || {}; const b = st.scores[game] = st.scores[game] || {}; const c = b[id]; if (!c || c.score < d.score) b[id] = {name:d.name, score:d.score, at:now()}; save(); emit(); },
    async topScores(game, n){ sync(); return toList((st.scores || {})[game] || {}).sort((a, b) => b.score - a.score || a.at - b.at).slice(0, n); }
  };
}
const useFb = (!REH || REH_LIVE) && !!(CFG.firebase && CFG.firebase.databaseURL && CFG.firebase.apiKey);
const Data = useFb ? firebaseData() : demoData();

/* ---------- 누가 바꿨는지 남기기 ----------
   운영자·주방 화면에서 이름을 정하면, 그 기기에서 바꾼 것마다 이름과 시간이 남아요. */
let LAST = null, PAGE = '';
const who = () => { if (!PAGE) return ''; const n = store.get('who', ''); return typeof n === 'string' ? n : ''; };
(function(){
  const w0 = Data.watch.bind(Data);
  Data.watch = (cb, err) => w0(s => { LAST = s; cb(s); }, err);
  let SNAP = null; const find = (k, id) => { const L = SNAP || LAST; return L && (L[k] || []).find(x => x.id === id); };
  const SEAT_W = {called:'호출했어요', done:'입장 처리', noshow:'미입장 처리', cancelled:'줄서기 취소', waiting:'다시 대기로'};
  const SHOP_W = {status:'가게 상태', seatOpen:'줄서기 받기', orderOpen:'주문 받기', notice:'공지', saleOn:'타임세일', sale:'세일 금액', voice:'음성 호출', name:'가게 이름', cls:'반', loc:'위치', tables:'테이블 수', avgMin:'평균 이용 시간', cookMin:'굽는 시간', cookSlots:'굽는 판 수', payCash:'현금 결제', payBank:'계좌이체', bank:'계좌', payFirst:'먼저 결제', reward:'쿠폰 내용', gate:'오픈 전 잠금', layout:'배치도'};
  const onoff = v => (v && typeof v === 'object') ? '바뀜' : v === true ? '켬' : v === false ? '끔' : v === 'open' ? '영업 중' : v === 'paused' ? '잠시 멈춤' : v === 'closed' ? '마감' : (v === '' ? '비움' : String(v).slice(0, 20));
  const log = what => { const by = who(); if (!by) return; Data.addLog({by, what:String(what).slice(0, 80), page:PAGE}).catch(() => {}); };
  const wrap = (name, fn) => { const f = Data[name].bind(Data); Data[name] = async function(...a){ const before = LAST; const r = await f(...a); try { SNAP = before; fn(...a); } catch (e) {} finally { SNAP = null; } return r; }; };
  const stamp = (name, i) => { const f = Data[name].bind(Data); Data[name] = function(...a){ const by = who(); if (by && a[i] && typeof a[i] === 'object' && !a[i].auto) a[i] = Object.assign({}, a[i], {by, byAt:Data.ts()}); return f(...a); }; };
  stamp('upOrder', 1); stamp('upSeat', 1); stamp('saveMenu', 1);
  { const f = Data.setShop.bind(Data); Data.setShop = p => { const by = who(); return f(by ? Object.assign({}, p, {editBy:by, editAt:Data.ts()}) : p); }; }
  wrap('upOrder', (id, p) => { const o = find('orders', id), n = o ? '주문 #' + o.no : '주문';
    if (p.status === 'cooking') log(n + (p.paid ? ' 결제 확인 → 만들기 시작' : ' 만들기 시작'));
    else if (p.status === 'ready') log(n + ' 다 됐어요 (호출)');
    else if (p.status === 'done') log(n + ' 손님에게 전달');
    else if (p.status === 'cancelled') log(n + ' 취소');
    else if (p.status === 'unpaid') log(n + ' 결제 대기로 되돌림');
    else if (p.paid) log(n + ' 결제 확인');
    else log(n + ' 수정'); });
  wrap('upSeat', (id, p) => { if (p.auto) return; const t = find('seats', id); log('자리 #' + (t ? t.no + ' ' + t.name : '') + ' ' + (SEAT_W[p.status] || '수정')); });
  wrap('saveMenu', (id, d) => { const m = id && find('menu', id), nm = d.name || (m && m.name) || '메뉴';
    if (!id) return log('메뉴 추가: ' + nm);
    const ch = [];
    if (m && d.price != null && +d.price !== +m.price) ch.push('가격 ' + (+m.price).toLocaleString() + '→' + (+d.price).toLocaleString() + '원');
    if (d.soldOut != null && !!d.soldOut !== !!(m && m.soldOut)) ch.push(d.soldOut ? '품절 표시' : '품절 풀기');
    if (d.stock !== undefined && m && String(d.stock) !== String(m.stock == null ? '' : m.stock)) ch.push('재고 ' + (d.stock === '' || d.stock == null ? '제한 없음' : d.stock + '개'));
    if (m && d.name && d.name !== m.name) ch.push('이름 ' + m.name + '→' + d.name);
    log(nm + ' ' + (ch.length ? ch.join(', ') : '수정')); });
  wrap('delMenu', id => { const m = find('menu', id); log('메뉴 삭제: ' + (m ? m.name : '')); });
  wrap('setShop', p => { const k = Object.keys(p).filter(x => SHOP_W[x]); if (!k.length) return;
    log(k.map(x => SHOP_W[x] + (x === 'bank' || x === 'notice' && p[x] ? ' 바꿈' : ' ' + onoff(p[x]))).join(', ')); });
  wrap('setPin', () => log('반 운영 PIN 바꿈'));
  wrap('reset', o => log('주문·자리 기록 초기화' + (o && o.menu ? ' (메뉴 포함)' : '')));
  wrap('giveCoupon', (id, d) => log('쿠폰 지급: ' + (d && d.name || '')));
  wrap('useCoupon', id => { const L = SNAP || LAST, c = L && L.coupons && L.coupons[id]; log('쿠폰 사용 처리: ' + (c && c.name || '')); });
  wrap('addOrder', (d) => { if (PAGE === '운영자') log('주문 직접 받음'); });
  wrap('addSeat', (d) => { if (PAGE === '운영자') log('현장 접수: ' + (d && d.name || '') + ' ' + (d && d.size || '') + '명'); });
})();
// 화면 위에 "👤 이름" 칩, 처음이면 이름 묻기
function whoChip(){ const n = who(); return '<button class="whochip" data-wf="who" aria-label="작업자 이름 바꾸기">👤 ' + (n ? esc(n) : '이름 정하기') + '</button>'; }
function whoAsk(force){
  if (!force && who()) return false;
  sheetPut('<div class="sheet-head"><span class="tile te">👤</span><h2 class="q" style="margin:0">지금 누가 일하고 있나요?</h2></div><p class="sub">이 기기에서 바꾼 것(결제 확인, 호출, 메뉴·설정 변경)마다 이 이름이 남아요. 실명 말고 별명도 괜찮아요.</p>' +
    '<form id="whoForm" autocomplete="off"><div class="field"><input id="whoIn" maxlength="6" placeholder="예: 노와" value="' + esc(who()) + '" aria-label="작업자 이름"></div><p class="err" id="whoErr"></p><div class="sheet-foot"><button class="btn lg block">시작하기</button></div></form>', 'who', 'tall');
  setTimeout(() => { const i = $('#whoIn'); if (i) i.focus(); }, 200);
  return true;
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'whoForm') return; e.preventDefault();
  const v = ($('#whoIn').value || '').trim();
  if (!v){ $('#whoErr').textContent = '이름을 적어 주세요'; return; }
  if (hasBad(v)){ $('#whoErr').textContent = '바른 말로 적어 주세요'; return; }
  store.set('who', v.slice(0, 6)); sheetClose(); toast(v + ' 님, 이제 바꾼 기록에 이름이 남아요');
  document.dispatchEvent(new CustomEvent('wf:who'));
});
document.addEventListener('click', e => { if (e.target.closest('[data-wf="who"]')) whoAsk(true); });
const setPage = p => { PAGE = p; };
// 변경 기록 목록
function logHtml(list, n){
  const L = (list || []).slice().sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, n || 60);
  if (!L.length) return '<p class="sub" style="margin:0;padding:6px 2px">아직 기록이 없어요. 위 👤 칩에서 이름을 정하면 바꾼 것마다 여기에 남아요.</p>';
  const hm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  return '<ul class="loglist">' + L.map(x => '<li><time>' + (x.t ? hm(x.t) : '') + '</time><b>' + esc(x.by || '?') + '</b><span>' + esc(x.what || '') + (x.page && x.page !== '운영자' ? ' <i>' + esc(x.page) + '</i>' : '') + '</span></li>').join('') + '</ul>';
}
const TS = () => (useFb && g.firebase ? g.firebase.database.ServerValue.TIMESTAMP : now());

/* 서버 시각과 이 기기 시각의 차이 – "5분 지남" 같은 계산에 써요 */
let skew = 0;
async function syncClock(){ if (!useFb || !g.firebase) return; try { g.firebase.database().ref('.info/serverTimeOffset').on('value', s => { skew = +s.val() || 0; }); } catch(e){} }
const srvNow = () => now() + skew;

/* ---------- 소리·진동·알림 ---------- */
let actx = null, flashTimer = null, origTitle = null;
function unlockAudio(){ try { actx = actx || new (g.AudioContext || g.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch(e){} }
function beep(freqs, vol){
  try {
    unlockAudio(); if (!actx) return;
    const t0 = actx.currentTime;
    (freqs || [880, 1175]).forEach((f, i) => {
      const o = actx.createOscillator(), gn = actx.createGain(), t = t0 + i * 0.2;
      o.type = 'sine'; o.frequency.value = f;
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol || 0.28, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      o.connect(gn); gn.connect(actx.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch(e){}
}
// 진동: 안드로이드는 vibrate, 아이폰은 사파리 스위치 햅틱(iOS 17.4~26.4)을 빌려 써요
let hapL = null;
function iosTap(){
  try {
    if (!hapL){ const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.id = 'wfHap'; i.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-9px';
      hapL = document.createElement('label'); hapL.htmlFor = 'wfHap'; hapL.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-9px'; hapL.setAttribute('aria-hidden', 'true'); i.tabIndex = -1;
      document.body.append(i, hapL); }
    hapL.click();
  } catch(e){}
}
const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p || [300, 120, 300, 120, 500]); else iosTap(); } catch(e){} };
function flashTitle(msg){
  if (document.visibilityState === 'visible' && document.hasFocus && document.hasFocus()) return;
  if (flashTimer) return;
  origTitle = document.title; let on = false;
  flashTimer = setInterval(() => { on = !on; document.title = on ? msg : origTitle; }, 900);
  const stop = () => { if (!flashTimer) return; clearInterval(flashTimer); flashTimer = null; document.title = origTitle; };
  document.addEventListener('visibilitychange', stop, {once:true}); g.addEventListener('focus', stop, {once:true});
}
document.addEventListener('pointerdown', unlockAudio, {once:true});

/* ---------- QR ---------- */
async function qrSvg(text){
  if (!g.qrcode) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js');
  const qr = g.qrcode(0, 'M'); qr.addData(text); qr.make();
  return qr.createSvgTag({cellSize:4, margin:0, scalable:true});
}
const pageUrl = (file, qs) => { try { const u = new URL(file + (qs || ''), location.href); if (REH) u.searchParams.set('reh', '1'); return u.href; } catch(e){ return file; } };
// 리허설 중에는 화면 사이를 옮겨 다녀도 리허설로 이어져요
if (REH && typeof document !== 'undefined') document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; try { const u = new URL(a.href); if (u.origin === location.origin && /\/(\w+\.html)?$/.test(u.pathname) && !(u.pathname === location.pathname && u.hash)){ u.searchParams.set('reh', '1'); a.href = u.href; } } catch(x){} }, true);

/* ---------- 화면 공통 (Nowa와 같은 모양) ---------- */
const LOGO = '<img class="markimg" src="waffle.svg" alt="" width="30" height="30">';
function hdrHtml(sub, actions){
  return '<div class="hdr-in"><div class="brand"><div><h1 aria-label="슈의 와플가게">' + LOGO + '<span class="wname">슈의 와플가게</span>' + (sub ? '<span class="h1sub">' + esc(sub) + '</span>' : '') + '</h1><p id="hdrCls">1학년 5반</p></div></div><div class="hdr-actions">' + (actions || '') + '</div></div>';
}
const conn = {online:true, ever:false, slow:false, fatal:null};
let connCb = () => {};
function onConn(cb){ connCb = cb || (() => {}); }
function connPill(){ return Data.mode === 'demo' ? '<span class="pill demo">' + (REH ? '리허설' : '데모') + '</span>' : conn.online ? '<span class="pill ' + (REH ? 'demo">리허설' : 'live">LIVE') + '</span>' : '<span class="pill">연결 끊김</span>'; }
function connBanner(){
  if (REH_LIVE && conn.online && !conn.fatal) return '<div class="banner">🎬 리허설 중이에요. 진짜 손님에게는 보이지 않아요.</div>';
  if (conn.fatal) return '<div class="banner err">' + esc(conn.fatal) + '</div>';
  if (REH && Data.mode === 'demo') return '<div class="banner">🎬 리허설 중이에요. 진짜 손님에게는 보이지 않아요. 운영 PIN은 1111이에요.</div>';
  if (Data.mode === 'demo') return '<div class="banner">데모 화면이에요. 이 브라우저 안에서만 동작하는 연습용 데이터예요. 데모 PIN은 1111이에요.</div>';
  if (!conn.online) return conn.ever ? '<div class="banner err">연결이 끊겼어요. 자동으로 다시 연결하고 있어요.</div>' : (conn.slow ? '<div class="banner err">서버에 연결하는 중이에요. 와이파이가 약하면 조금 걸릴 수 있어요.</div>' : '');
  return '';
}
function watchConn(){
  let t = null;
  Data.onConnection(on => {
    conn.online = on; if (on){ conn.ever = true; conn.slow = false; clearTimeout(t); }
    else if (!conn.ever){ clearTimeout(t); t = setTimeout(() => { conn.slow = true; connCb(); }, 4000); }
    connCb();
  });
}
function fail(msg){ conn.fatal = msg; connCb(); }
function boot(onData){
  return Data.init().then(() => {
    syncClock(); watchConn();
    // 오픈 시각(서버 시간 기준)을 넘는 순간 한 번 새로고침해서 열려요. 폰 시계가 틀려도 서버 시간을 따라요.
    { let wasPre = isPre(srvNow()); const w = setInterval(() => { if (wasPre !== isPre(srvNow())){ clearInterval(w); setTimeout(() => location.reload(), 1000 + Math.random() * 7000); } }, 1000); }
    let first = true;
    const wrapped = v => { onData(v); if (first){ first = false; if (splashEl) splashHide(); else enterOnce(); } };
    return Data.watch(wrapped, e => { splashHide(true); fail(e && /permission/i.test(String(e.code || e.message)) ? '데이터베이스 규칙에 waffle 항목이 아직 없어요. 운영진이 Firebase 규칙을 업데이트해야 해요.' : '서버에 연결하지 못했어요. 와이파이를 확인하고 새로고침해 주세요.'); });
  }).catch(e => { console.error(e); splashHide(true); fail('서버에 연결하지 못했어요. 와이파이를 확인하고 새로고침해 주세요.'); });
}




/* ---------- 반 안 배치도 ---------- */
// 가로로 긴 교실: 아랫벽 양 끝에 문 2개, 오른쪽 벽에 칠판, 책상 14개. 운영자 설정에서 끌어서 옮길 수 있어요.
const LAYOUT_DEFAULT = {cook:[835, 125], counter:[835, 315], kiosk:[690, 470], inDoor:'R', desks:14, tset:'4,4,4,2'};
const LAY_ITEMS = {cook:{e:'🔥', t:'굽는 곳', c:'#FFE1CF'}, counter:{e:'🧇', t:'받는 곳', c:'#FFF0B8'}, kiosk:{e:'📱', t:'키오스크', c:'#D6F3E6'}};
const LAY_X = [125, 875], LAY_Y = [85, 495];
function layoutOf(shop){
  const L = Object.assign({}, LAYOUT_DEFAULT, (shop && typeof shop.layout === 'object' && shop.layout) || {});
  ['cook', 'counter', 'kiosk'].forEach(k => { const p = L[k]; if (!Array.isArray(p) || p.length !== 2 || !isFinite(p[0]) || !isFinite(p[1])) L[k] = LAYOUT_DEFAULT[k].slice(); else L[k] = [Math.max(LAY_X[0], Math.min(LAY_X[1], Math.round(+p[0]))), Math.max(LAY_Y[0], Math.min(LAY_Y[1], Math.round(+p[1])))]; });
  L.desks = Math.max(0, Math.min(40, Math.round(+L.desks) || 0)); if (L.inDoor !== 'L') L.inDoor = 'R';
  L.tables = String(L.tset == null ? '' : L.tset).split(/[^0-9]+/).map(Number).filter(n => n === 2 || n === 4).slice(0, 12);
  L.tset = L.tables.join(',');
  return L;
}
// hi: 'counter' | 'kiosk' | 'cook' | 'seat' | 'in' — 강조할 곳. edit: 운영자 편집(끌기)
function layoutSvg(shop, hi, edit){
  const L = layoutOf(shop), W = 1000, H = 640, F = 'font-family="inherit"';
  const doorL = [60, 210], doorR = [730, 880];
  let g = '<rect x="20" y="20" width="960" height="540" rx="18" fill="#FFFDF7" stroke="#5B3A29" stroke-width="10"/>';
  [[doorL, L.inDoor === 'L'], [doorR, L.inDoor === 'R']].forEach(([d, isIn]) => {
    const w = d[1] - d[0], cx = (d[0] + d[1]) / 2;
    g += '<rect x="' + d[0] + '" y="548" width="' + w + '" height="24" fill="#FFFDF7"/>' +
      '<path d="M' + d[0] + ' 560 A' + w + ' ' + w + ' 0 0 1 ' + d[1] + ' ' + (560 - w) + '" fill="none" stroke="#D3C2B0" stroke-width="3" stroke-dasharray="9 8"/>' +
      '<g class="lay-door' + (isIn && hi === 'in' ? ' hi' : '') + '"><rect x="' + (cx - 100) + '" y="580" width="200" height="50" rx="25" fill="' + (isIn ? (hi === 'in' ? '#D84A1C' : '#3FB585') : '#E9DFD3') + '"/><text x="' + cx + '" y="614" text-anchor="middle" font-size="27" font-weight="800" fill="' + (isIn ? '#fff' : '#6B5444') + '" ' + F + '>' + (isIn ? '들어오는 문 ↑' : '나가는 문 ↓') + '</text></g>';
  });
  g += '<rect x="956" y="100" width="18" height="380" rx="6" fill="#2F6B4F"/><text x="932" y="290" text-anchor="middle" font-size="26" font-weight="800" fill="#2F6B4F" transform="rotate(90 932 290)" ' + F + '>칠판</text>';
  // 테이블: 4인 = 책상 4개(2x2), 2인 = 책상 2개(마주 보기). 의자는 동그라미.
  const T = L.tables, n = T.length, x0 = 50, x1 = 600, y0 = 40, y1 = 450;
  if (n){
    const cols = n <= 2 ? n : n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), cw = (x1 - x0) / cols, rh = Math.min(200, (y1 - y0) / rows);
    const yTop = y0 + Math.max(0, ((y1 - y0) - rows * rh) / 2), sc = Math.min(1.35, cw / 190, rh / 170);
    let d = '';
    T.forEach((sz, i) => {
      const c = i % cols, r = Math.floor(i / cols), cx = x0 + c * cw + cw / 2, cy = yTop + r * rh + rh / 2;
      const dc = sz === 4 ? 2 : 1, dwid = 66, dht = 46, tw = dc * dwid + (dc - 1) * 4, th = 2 * dht + 4;
      let t = '';
      for (let rr = 0; rr < 2; rr++) for (let cc = 0; cc < dc; cc++) t += '<rect x="' + (-tw / 2 + cc * (dwid + 4)) + '" y="' + (-th / 2 + rr * (dht + 4)) + '" width="' + dwid + '" height="' + dht + '" rx="8" fill="' + (hi === 'seat' ? '#FFD9C2' : '#F1E6D8') + '" stroke="#B89B80" stroke-width="3"/>';
      for (let cc = 0; cc < dc; cc++){ const chx = -tw / 2 + cc * (dwid + 4) + dwid / 2; t += '<circle cx="' + chx + '" cy="' + (-th / 2 - 17) + '" r="13" fill="#E7D4BF"/><circle cx="' + chx + '" cy="' + (th / 2 + 17) + '" r="13" fill="#E7D4BF"/>'; }
      t += '<circle r="22" fill="#fff" stroke="#B89B80" stroke-width="3"/><text y="9" text-anchor="middle" font-size="24" font-weight="800" fill="#5B3A29" ' + F + '>' + (i + 1) + '</text>' +
        '<text x="' + (tw / 2 + 10) + '" y="' + (-th / 2 + 6) + '" font-size="21" font-weight="800" fill="#A07F63" ' + F + '>' + sz + '인</text>';
      d += '<g transform="translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ') scale(' + sc.toFixed(3) + ')">' + t + '</g>';
    });
    g += '<g class="lay-desks">' + d + '</g>';
    const seats = T.reduce((a, b) => a + b, 0);
    g += '<text x="' + ((x0 + x1) / 2) + '" y="' + Math.min(540, yTop + rows * rh + 34).toFixed(0) + '" text-anchor="middle" font-size="28" font-weight="800" fill="#8A6B52" ' + F + '>🍽️ 먹는 자리 · 테이블 ' + n + '개 (' + seats + '명)</text>';
  }
  Object.keys(LAY_ITEMS).forEach(k => {
    const it = LAY_ITEMS[k], p = L[k], on = hi === k;
    g += '<g class="lay-it' + (on ? ' hi' : '') + (edit ? ' drag' : '') + '" data-k="' + k + '" transform="translate(' + p[0] + ' ' + p[1] + ')">' +
      (on ? '<circle r="125" fill="#FF7A45" opacity=".2" class="lay-pulse"/>' : '') +
      '<rect x="-108" y="-56" width="216" height="112" rx="24" fill="' + it.c + '" stroke="' + (on ? '#D84A1C' : '#5B3A29') + '" stroke-width="' + (on ? 8 : 4.5) + '"/>' +
      '<text y="-4" text-anchor="middle" font-size="40" ' + F + '>' + it.e + '</text><text y="38" text-anchor="middle" font-size="32" font-weight="800" fill="#4A2E1E" ' + F + '>' + it.t + '</text>' +
      (on && !edit ? '<g transform="translate(0 ' + (p[1] < 150 ? 96 : -88) + ')"><rect x="-90" y="-26" width="180" height="48" rx="24" fill="#D84A1C"/><text y="9" text-anchor="middle" font-size="27" font-weight="800" fill="#fff" ' + F + '>여기예요!</text></g>' : '') + '</g>';
  });
  return '<svg class="laysvg' + (edit ? ' edit' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="반 안 배치도: 아래쪽 양 끝에 문, 오른쪽에 칠판, 굽는 곳·받는 곳·키오스크 위치">' + g + '</svg>';
}
// 운영자 편집: 끌어서 옮기면 onMove(k, [x, y]) 가 불려요
function layoutDrag(svg, onMove){
  if (!svg || svg._lay) return; svg._lay = true;
  let cur = null;
  const pt = e => { const r = svg.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 640)]; };
  svg.addEventListener('pointerdown', e => { const g = e.target.closest('.lay-it'); if (!g) return; e.preventDefault(); cur = {g, k:g.dataset.k}; try { svg.setPointerCapture(e.pointerId); } catch(_){} g.classList.add('moving'); });
  svg.addEventListener('pointermove', e => { if (!cur) return; const [x, y] = pt(e); cur.p = [Math.max(LAY_X[0], Math.min(LAY_X[1], x)), Math.max(LAY_Y[0], Math.min(LAY_Y[1], y))]; cur.g.setAttribute('transform', 'translate(' + cur.p[0] + ' ' + cur.p[1] + ')'); });
  const end = () => { if (!cur) return; cur.g.classList.remove('moving'); if (cur.p) onMove(cur.k, cur.p); cur = null; };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
}

/* ---------- 머리글 높이 → 아래 고정 탭이 머리글 밑에 딱 붙게 ---------- */
(function(){
  if (typeof document === 'undefined') return;
  let last = -1;
  const sync = () => { const h = document.getElementById('hdr'); if (!h) return; const p = getComputedStyle(h).position; const v = (p === 'sticky' || p === 'fixed') ? h.offsetHeight : 0; if (v !== last){ last = v; document.documentElement.style.setProperty('--hdrh', v + 'px'); } };
  const go = () => { sync(); try { new ResizeObserver(sync).observe(document.body); } catch(e){ setInterval(sync, 1000); } window.addEventListener('resize', sync); };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();

/* ---------- 폰 기울기 → 빛 반사 ---------- */
const tilt = {x:0, y:0, on:false, asked:false};
let tb = null, tAsk = false;
function onOri(e){
  if (e.gamma == null || e.beta == null) return;
  let g = e.gamma, b = e.beta;
  const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  if (ang === 90){ [g, b] = [b, -g]; } else if (ang === -90 || ang === 270){ [g, b] = [-b, g]; }
  if (!tb) tb = {g, b};
  tb.g += (g - tb.g) * 0.004; tb.b += (b - tb.b) * 0.004; // 들고 있는 자세에 천천히 맞춰져요
  tilt.x = Math.max(-1, Math.min(1, (g - tb.g) / 25));
  tilt.y = Math.max(-1, Math.min(1, (b - tb.b) / 25));
  tilt.on = true;
}
function tiltStart(){
  if (tAsk) return; tAsk = true;
  const listen = () => window.addEventListener('deviceorientation', onOri);
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function'){
    // 아이폰은 한 번 눌러야 허락을 물어볼 수 있어요
    const ask = () => { document.removeEventListener('click', ask, true); document.removeEventListener('touchend', ask, true); D.requestPermission().then(r => { if (r === 'granted') listen(); }).catch(() => {}); };
    document.addEventListener('click', ask, true); document.addEventListener('touchend', ask, true);
  } else if (D) listen();
  // 컴퓨터에선 마우스 위치로 대신해요
  window.addEventListener('pointermove', e => { if (tilt.on || e.pointerType !== 'mouse') return; tilt.x = (e.clientX / innerWidth) * 2 - 1; tilt.y = (e.clientY / innerHeight) * 2 - 1; }, {passive:true});
}

/* ---------- 안정화 도우미 ---------- */
function timeout(p, ms, msg){ let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg || 'timeout')), ms); })]).finally(() => clearTimeout(t)); }
function needOnline(){ return Data.mode === 'demo' || conn.online; }
// 화면이 꺼지지 않게 (키오스크·전광판·주방·운영자)
function keepAwake(){
  let lock = null;
  const get = async () => { try { if ('wakeLock' in navigator && document.visibilityState === 'visible' && !lock){ lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) {} };
  get(); document.addEventListener('visibilitychange', get); document.addEventListener('pointerdown', get, {passive:true});
}
// 예상 못 한 오류가 나도 화면이 멈추지 않게, 기록만 남기고 넘어가요
const errLog = [];
function logErr(e){ try { errLog.push({t:Date.now(), m:String(e && (e.message || e.reason || e) || '').slice(0, 200)}); if (errLog.length > 30) errLog.shift(); sessionStorage.setItem('wf.err', JSON.stringify(errLog)); } catch (x) {} }
window.addEventListener('error', e => logErr(e.error || e.message));
window.addEventListener('unhandledrejection', e => { logErr(e.reason); e.preventDefault(); });
// 오래 켜 둔 화면은 손님이 없을 때 조용히 새로고침해서 느려지지 않게 해요
function freshen(isIdle, hours){
  const start = Date.now();
  setInterval(() => { if (Date.now() - start > (hours || 3) * 3600e3 && isIdle() && navigator.onLine !== false) location.reload(); }, 60e3);
}
// 와이파이가 다시 잡히면 바로 다시 연결해 봐요
window.addEventListener('online', () => { try { if (Data.mode !== 'demo' && window.firebase && firebase.database) { firebase.database().goOffline(); firebase.database().goOnline(); } } catch (e) {} });

/* 아래에서 올라오는 시트 (Nowa와 같은 동작) */
function sheetPut(body, key, cls){
  const host = $('#sheet'); if (!host) return;
  const cur = host.querySelector('.sheet');
  if (cur && host.querySelector('.scrim')){
    const changed = cur.dataset.key !== key;
    cur.className = 'sheet' + (cls ? ' ' + cls : '') + ' kept' + (changed ? ' swap' : '');
    cur.dataset.key = key; cur.innerHTML = body; if (changed) cur.scrollTop = 0; return;
  }
  host.innerHTML = '<div class="scrim" data-act="closeSheet"></div><div class="sheet' + (cls ? ' ' + cls : '') + '" role="dialog" aria-modal="true" data-key="' + esc(key) + '">' + body + '</div>';
}
function sheetClose(){ const h = $('#sheet'); if (h) h.innerHTML = ''; }
const sheetOpen = () => !!($('#sheet') && $('#sheet').querySelector('.sheet'));
const sheetHead = (title, icon, color) => '<div class="sheet-head"><div class="sheet-title">' + (icon ? '<span class="tile"><span class="te">' + esc(icon) + '</span></span>' : '') + '<h2>' + esc(title) + '</h2></div><button class="x" data-act="closeSheet" aria-label="닫기">✕</button></div>';
const CHECK = '<svg class="check" viewBox="0 0 52 52" aria-hidden="true"><circle class="c-ring" cx="26" cy="26" r="23"/><path class="c-tick" d="M15 27l8 8 14-16"/></svg>';
const sw = (act, on, label, extra) => '<button class="switch" role="switch" aria-label="' + esc(label) + '" aria-checked="' + !!on + '" data-act="' + act + '"' + (extra || '') + '><i></i></button>';
const setRow = (label, sub, ctl) => '<div class="st-row"><div><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (ctl || '') + '</div>';
function confetti(n){
  try {
    if (g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#3182F6', '#E23D4B', '#F2A100', '#0E8A43', '#0A7C99', '#CF2F8E', '#2457E6', '#FFD93D'];
    const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < (n || 46); i++){
      const p = document.createElement('i');
      p.style.left = (Math.random() * 100) + '%'; p.style.background = colors[i % colors.length];
      p.style.setProperty('--x', (Math.random() * 160 - 80) + 'px'); p.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
      p.style.setProperty('--d', (1.7 + Math.random() * 1.4) + 's'); p.style.animationDelay = (Math.random() * 0.35) + 's';
      box.appendChild(p);
    }
    document.body.appendChild(box); setTimeout(() => box.remove(), 3800);
  } catch(e){}
}
const ico = e => '<span class="te">' + esc(e || '🧇') + '</span>';
const colorOf = (m, i) => Number.isInteger(m && m.color) ? ((m.color % 8) + 8) % 8 : (cyrb53(String((m && (m.id || m.name)) || i)) % 8);
/* 테마: Nowa처럼 기기 설정을 따라가고, 설정에서 바꿀 수 있어요 */
function themeApply(v){ const r = document.documentElement; if (v === 'light' || v === 'dark') r.setAttribute('data-theme', v); else r.removeAttribute('data-theme'); }
themeApply(store.get('theme', 'auto'));


/* ---------- 들어갈 때 애니메이션 (Nowa 시작 화면과 같은 방식) ---------- */
const SPLASH_WAFFLE = '<svg class="wf-sp-waf" viewBox="0 0 128 128" aria-hidden="true">' +
  '<g class="wf-sp-wbody"><rect x="20" y="30" width="88" height="80" rx="16" fill="#E39B12"/><rect x="20" y="24" width="88" height="80" rx="16" fill="#FFC93C"/>' +
  '<path d="M42 26v76M64 26v76M86 26v76M22 46h84M22 64h84M22 82h84" stroke="#E39B12" stroke-width="6" stroke-linecap="round"/></g>' +
  '<g class="wf-sp-cream"><path d="M36 26c0 12 8 17 15 16 7-1 7-10 13-10s8 12 16 12c8 0 10-8 10-18z" fill="#fff"/><circle cx="84" cy="20" r="7" fill="#FF5C8A"/></g>' +
  '<g class="wf-sp-steam" fill="none" stroke="#9CC4E6" stroke-width="3" stroke-linecap="round"><path d="M46 14c-4-5 4-8 0-13"/><path d="M64 12c-4-5 4-8 0-13"/></g></svg>';
let splashAt = 0, splashEl = null;
const D_CLS = () => (g.WF_CLS || '1학년 5반');
function splashShow(sub, line){
  // 새 버전이 나오면 다시 보여 주고, 그 뒤엔 10분에 한 번만 보여요
  try { const k = localStorage.getItem('wf.sp.' + location.pathname); if (k && k.split('|')[0] === WV && Date.now() - +k.split('|')[1] < 600000) return; } catch(e){}
  // 와플이 접시 위로 떨어져 통통 튀고, 크림이 올라가고, 이름이 한 글자씩 튀어나와요
  const snow = Array.from({length:22}, (_, i) => '<i style="left:' + (i * 4.6 + Math.random() * 3).toFixed(1) + '%;animation-duration:' + (3.5 + Math.random() * 3).toFixed(1) + 's;animation-delay:-' + (Math.random() * 4).toFixed(1) + 's;width:' + (4 + Math.random() * 6 | 0) + 'px"></i>').join('');
  const name = Array.from('슈의 와플가게').map((ch, i) => ch === ' ' ? '<span class="sp" > </span>' : '<span style="animation-delay:' + (1.0 + i * 0.06).toFixed(2) + 's">' + esc(ch) + '</span>').join('');
  splashEl = document.createElement('div'); splashEl.id = 'splash'; splashEl.className = 'wf-sp3'; splashEl.setAttribute('aria-hidden', 'true');
  splashEl.innerHTML = '<div class="sp3-snow">' + snow + '</div><div class="sp3-box"><div class="sp3-stage"><div class="sp3-ice"></div><img class="sp3-chef" src="chef.svg" alt=""><div class="sp3-waffle">' + SPLASH_WAFFLE + '<span class="sp3-heart">✨</span></div></div>' +
    '<h1 class="sp3-name">' + name + '</h1>' + (sub ? '<span class="sp3-sub">' + esc(D_CLS()) + ' · ' + esc(sub) + '</span>' : '') + '<p class="sp3-line">' + esc(line || '갓 구운 와플, 줄은 폰이 대신 서요') + '</p><p class="sp3-with"><img src="nowa-mark.svg" alt="" width="24" height="18"> with Nowa by Ctrl+C</p></div>';
  document.body.appendChild(splashEl); splashAt = Date.now();
  splashEl.addEventListener('click', () => splashHide(true));
  setTimeout(() => splashHide(), 6500);
}
function splashHide(now){
  const el = splashEl; if (!el || el.dataset.out) return;
  el.dataset.out = '1'; try { localStorage.setItem('wf.sp.' + location.pathname, WV + '|' + Date.now()); } catch(e){}
  const wait = now ? 0 : Math.max(0, 2700 - (Date.now() - splashAt));
  setTimeout(() => { el.classList.add('out'); document.body.classList.add('enter'); setTimeout(() => { el.remove(); }, 900); setTimeout(() => document.body.classList.remove('enter'), 2000); }, wait);
}
/* 시작 화면 없이 들어올 때도 카드가 차례로 올라와요 */
function enterOnce(){ if (splashEl) return; document.body.classList.add('enter'); setTimeout(() => document.body.classList.remove('enter'), 1600); }

/* ---------- 새 버전 자동 확인 ---------- */
(function(){
  if (!/^https?:/.test(location.protocol)) return;
  let shown = false;
  async function check(){
    try {
      const r = await fetch('version.json?t=' + now(), {cache:'no-store'}); if (!r.ok) return;
      const v = String((await r.json()).v || '');
      if (!v || v === WV) return;
      const key = 'wf.upd.' + v; if (sessionStorage.getItem(key)) return;
      if (document.visibilityState === 'hidden' || g.WF_AUTO_RELOAD){ sessionStorage.setItem(key, '1'); const u = new URL(location.href); u.searchParams.set('u', v); location.replace(u.href); return; }
      if (shown) return; shown = true;
      const b = document.createElement('div'); b.id = 'updbar';
      b.innerHTML = '<span>새 버전이 있어요</span><button type="button">지금 바꾸기</button>';
      b.querySelector('button').onclick = () => { sessionStorage.setItem(key, '1'); const u = new URL(location.href); u.searchParams.set('u', v); location.replace(u.href); };
      document.body.appendChild(b);
    } catch(e){}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setTimeout(check, 5000); setInterval(check, 5 * 60 * 1000);
})();

const MOODS = [{v:5, e:'😍', t:'최고예요'}, {v:4, e:'😊', t:'좋아요'}, {v:3, e:'😐', t:'보통이에요'}, {v:2, e:'😕', t:'아쉬워요'}, {v:1, e:'😢', t:'별로예요'}];
const BAD_TEXT = ['시발','씨발','ㅅㅂ','ㅆㅂ','병신','ㅂㅅ','지랄','ㅈㄹ','새끼','존나','ㅈㄴ','좆','섹스','꺼져','닥쳐','미친','쓰레기','죽어','죽인','개같','엿먹'];
const hasBad = t => { const n = String(t || '').replace(/[\s.,!?~\-_*]/g, ''); return BAD_TEXT.some(w => n.indexOf(w) >= 0); };
const optLabel = it => it.opts && it.opts.length ? ' (' + it.opts.join(', ') + ')' : '';
/* 1등 찾기: 게임별 오늘의 1등 */
function kings(scores){ return [['catch','🧇 와플 받기'],['stack','🥞 와플 쌓기'],['jump','🏃 와플 점프']].map(([k, n]) => { const b = (scores || {})[k] || {}; const l = Object.keys(b).map(id => Object.assign({id}, b[id])).sort((a, c) => c.score - a.score || (a.at || 0) - (c.at || 0)); return l[0] ? {game:k, label:n, top:l[0]} : null; }).filter(Boolean); }
g.WF = {optToggle, optMissing, who, whoChip, whoAsk, setPage, logHtml, MOODS, hasBad, optLabel, kings, WV, CFG, $, $$, esc, won, now, srvNow, TS, checkName, toast, hashPin, store, SHOP_DEFAULT, MENU_DEFAULT, SEAT_ST, ORDER_ST, ORDER_TXT, NOSHOW_MIN,
  derive, seatAhead, Data, useFb, beep, buzz, flashTitle, unlockAudio, qrSvg, pageUrl, boot, fail, splashShow, splashHide,
  OPEN_AT, OPEN_TXT, LAYOUT_DEFAULT, layoutOf, layoutSvg, layoutDrag,
  LOGO, hdrHtml, conn, onConn, tilt, tiltStart, timeout, needOnline, keepAwake, freshen, errLog, connPill, connBanner, sheetPut, sheetClose, sheetOpen, sheetHead, CHECK, sw, setRow, confetti, ico, colorOf, themeApply};
})(window);

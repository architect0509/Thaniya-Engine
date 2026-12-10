/*!
 * Thaniya Root — 모든 Thaniya 프로그램의 작업물을 "한 루트"에서 관리하는 공용 모듈
 * ---------------------------------------------------------------------------
 *  같은 파일을 Pixel-meow · Thaniya-Animation · Thaniya-Engine · Thaniya-SoundLab · Thaniya-Project
 *  다섯 저장소에 그대로 복사해 씁니다. (고칠 때는 다섯 곳 모두 같은 내용으로 바꿔 주세요)
 *
 *  저장 구조
 *    네 프로그램은 모두 https://architect0509.github.io 에서 열리므로 브라우저 저장소를 함께 씁니다.
 *    그 안에 IndexedDB 데이터베이스 하나를 "루트"로 둡니다.
 *
 *      thaniya-root (IndexedDB)
 *        ├─ folders : { id, app, parent, name, created, updated }       ← 프로그램별 폴더 트리
 *        └─ items   : { key:"app|id", app, id, title, sub, thumb,
 *                       created, updated, folder }                     ← 작업물 목록(카탈로그)
 *
 *      루트 / pixel   / (폴더…) / 작품
 *           / anim    / (폴더…) / 작품
 *           / engine  / (폴더…) / 프로젝트
 *           / sound   / (폴더…) / 곡
 *
 *    실제 작업 데이터는 지금처럼 각 프로그램 저장소(pixel-meow, thaniya-animation, thaniya.pj.*, hc-proj-*)에
 *    그대로 있고, 루트에는 "어느 폴더에 있는지 + 목록용 정보"만 모읍니다. 그래서 예전 데이터와 그대로 호환됩니다.
 *
 *  Thaniya-Project(https://thaniya.co.kr)의 통합 허브는 출처(origin)가 달라 이 저장소를 직접 못 읽기 때문에,
 *  thaniya-root-bridge.html 을 잠깐 창으로 열어 postMessage 로 목록을 받고 변경 사항을 보냅니다.
 *
 *  사용법 (마이페이지)
 *    ThaniyaRoot.mount({
 *      app:'anim', grid:'#grid', card:'.card', idOf:el=>el.dataset.id,
 *      items:()=>[{id,title,sub,thumb,created,updated}],   // 카탈로그 동기화용 목록
 *      search:'#q',                                        // 검색 중에는 모든 폴더의 작업물을 보여 줌
 *      open:id=>{...}, onNew:()=>{...}, newButtons:'#bNew'
 *    });
 *    ThaniyaRoot.refresh()  // 목록을 다시 읽었을 때 (카드 다시 그리기는 자동으로 감지)
 */
(function () {
  'use strict';
  if (window.ThaniyaRoot) return;

  /* ───────── 프로그램 정보 ───────── */
  var GH = 'https://architect0509.github.io/';
  var HUB_URL = 'https://thaniya.co.kr/hub.html';
  var BRIDGE_URL = window.THANIYA_ROOT_BRIDGE || GH + 'Thaniya-Animation/thaniya-root-bridge.html';   /* 테스트할 때만 바꿔 쓰는 값 */
  var APPS = {
    pixel: { key: 'pixel', name: 'Pixel-meow', short: 'Pixel-meow', kind: '픽셀 아트', unit: '작품',
      a: '#ff5fa2', b: '#ff9f5a', base: GH + 'Pixel-meow/', mypage: 'mypage.html', editor: 'canvas/canvas.html?new=1' },
    anim: { key: 'anim', name: 'Thaniya Animation', short: 'Animation', kind: '애니메이션', unit: '작품',
      a: '#f7c23c', b: '#ef8a1f', base: GH + 'Thaniya-Animation/', mypage: 'mypage.html', editor: 'edit.html' },
    engine: { key: 'engine', name: 'Thaniya Engine', short: 'Engine', kind: '게임 프로젝트', unit: '프로젝트',
      a: '#8a7dff', b: '#4fa6ff', base: GH + 'Thaniya-Engine/', mypage: 'mypage.html', editor: 'edit.html' },
    sound: { key: 'sound', name: 'Thaniya SoundLab', short: 'SoundLab', kind: '곡', unit: '곡',
      a: '#26d0a8', b: '#1f96d6', base: GH + 'Thaniya-SoundLab/', mypage: 'mypage.html', editor: 'edit.html' }
  };
  var ORDER = ['pixel', 'anim', 'engine', 'sound'];
  /* 허브가 루트 목록을 받아 갈 수 있는 주소 (브리지가 확인) */
  var HUB_ORIGINS = [/^https:\/\/(www\.)?thaniya\.co\.kr$/, /^https:\/\/architect0509\.github\.io$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

  var now = function () { return Date.now(); };
  var uid = function () { return 'f' + now().toString(36) + Math.random().toString(36).slice(2, 7); };
  var ikey = function (app, id) { return app + '|' + id; };
  var clean = function (s) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ───────── 폴더 트리 계산 (허브와 마이페이지가 함께 씀 · 저장소와 무관한 순수 함수) ───────── */
  function folderById(st, id) { for (var i = 0; i < st.folders.length; i++) if (st.folders[i].id === id) return st.folders[i]; return null; }
  function children(st, app, parent) {
    parent = parent || null;
    return st.folders.filter(function (f) { return f.app === app && (f.parent || null) === parent; })
      .sort(function (x, y) { return String(x.name).localeCompare(String(y.name), 'ko'); });
  }
  function itemsIn(st, app, folder) {
    folder = folder || null;
    return st.items.filter(function (i) { return i.app === app && (i.folder || null) === folder; });
  }
  function pathOf(st, id) { var out = [], f = folderById(st, id), guard = 0; while (f && guard++ < 64) { out.unshift(f); f = f.parent ? folderById(st, f.parent) : null; } return out; }
  function descendants(st, id) { var out = [], q = [id]; while (q.length) { var p = q.shift(); st.folders.forEach(function (f) { if (f.parent === p) { out.push(f.id); q.push(f.id); } }); } return out; }
  /* 폴더 안(하위 폴더 포함) 작업물 수 */
  function countDeep(st, app, folder) {
    var ids = {}; ids[folder] = 1; descendants(st, folder).forEach(function (d) { ids[d] = 1; });
    return st.items.filter(function (i) { return i.app === app && ids[i.folder]; }).length;
  }
  function applyOp(st, op) {
    if (!op || !op.op) return false;
    var f, t;
    switch (op.op) {
      case 'mkdir':
        if (!APPS[op.app] || !clean(op.name)) return false;
        if (op.id && folderById(st, op.id)) return false;
        t = op.parent ? folderById(st, op.parent) : null;
        st.folders.push({ id: op.id || uid(), app: op.app, parent: t && t.app === op.app ? t.id : null, name: clean(op.name), created: op.t || now(), updated: op.t || now() });
        return true;
      case 'rename':
        f = folderById(st, op.id); if (!f || !clean(op.name)) return false;
        f.name = clean(op.name); f.updated = op.t || now(); return true;
      case 'rmdir':   // 폴더만 지우고, 안에 있던 폴더 · 작업물은 한 단계 위로 올려요 (작업물은 지우지 않음)
        f = folderById(st, op.id); if (!f) return false;
        st.folders.forEach(function (c) { if (c.parent === f.id) c.parent = f.parent || null; });
        st.items.forEach(function (i) { if (i.folder === f.id) i.folder = f.parent || null; });
        st.folders.splice(st.folders.indexOf(f), 1); return true;
      case 'mvdir':
        f = folderById(st, op.id); if (!f) return false;
        t = op.parent ? folderById(st, op.parent) : null;
        if (op.parent && (!t || t.app !== f.app)) return false;
        if (t && (t.id === f.id || descendants(st, f.id).indexOf(t.id) >= 0)) return false;   // 자기 안으로는 못 옮김
        f.parent = t ? t.id : null; f.updated = op.t || now(); return true;
      case 'mv':
        var it = null; for (var i = 0; i < st.items.length; i++) if (st.items[i].key === ikey(op.app, op.item)) { it = st.items[i]; break; }
        if (!it) return false;
        t = op.folder ? folderById(st, op.folder) : null;
        if (op.folder && (!t || t.app !== op.app)) return false;
        it.folder = t ? t.id : null; return true;
    }
    return false;
  }

  /* ───────── IndexedDB 루트 ───────── */
  var DBN = 'thaniya-root', dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('IndexedDB를 쓸 수 없어요'));
      var r;
      try { r = indexedDB.open(DBN, 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('folders')) d.createObjectStore('folders', { keyPath: 'id' }).createIndex('app', 'app');
        if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'key' }).createIndex('app', 'app');
      };
      r.onsuccess = function () { var d = r.result; d.onversionchange = function () { d.close(); dbp = null; }; res(d); };
      r.onerror = function () { rej(r.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function getAll(store, app) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var s = d.transaction(store, 'readonly').objectStore(store);
        var r = app ? s.index('app').getAll(app) : s.getAll();
        r.onsuccess = function () { res(r.result || []); }; r.onerror = function () { rej(r.error); };
      });
    });
  }
  /* writes: { folders:{put:[],del:[]}, items:{put:[],del:[]} } — 한 트랜잭션으로 */
  function write(w) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(['folders', 'items'], 'readwrite');
        ['folders', 'items'].forEach(function (n) {
          var s = t.objectStore(n), x = w[n] || {};
          (x.del || []).forEach(function (k) { s.delete(k); });
          (x.put || []).forEach(function (v) { s.put(v); });
        });
        t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error); };
      });
    });
  }
  function load(app) { return Promise.all([getAll('folders', app), getAll('items', app)]).then(function (r) { return { folders: r[0], items: r[1] }; }); }

  var bc = null; try { bc = new BroadcastChannel('thaniya-root'); } catch (e) {}
  function notify() { try { bc && bc.postMessage({ t: now() }); } catch (e) {} }

  /* 여러 작업을 한꺼번에 적용 (허브 동기화 · 마이페이지 공용) */
  function applyOps(ops, app) {
    return load(app).then(function (st) {
      var before = {}; st.items.forEach(function (i) { before[i.key] = i.folder || null; });
      var beforeF = JSON.stringify(st.folders), n = 0;
      (ops || []).forEach(function (op) { if (applyOp(st, op)) n++; });
      if (!n) return 0;
      var ids = {}; st.folders.forEach(function (f) { ids[f.id] = 1; });
      var oldF = JSON.parse(beforeF), delF = oldF.filter(function (f) { return !ids[f.id]; }).map(function (f) { return f.id; });
      var putI = st.items.filter(function (i) { return (i.folder || null) !== before[i.key]; });
      return write({ folders: { put: st.folders, del: delF }, items: { put: putI } }).then(function () { notify(); return n; });
    });
  }

  /* 새로 만들기를 누른 폴더 기억 → 다음 동기화 때 새로 생긴 작업물을 그 폴더에 넣어요 */
  var PK = 'thaniya-root.pending';
  function setPending(app, folder) { try { var p = JSON.parse(localStorage.getItem(PK) || '{}'); p[app] = { folder: folder || null, t: now() }; localStorage.setItem(PK, JSON.stringify(p)); } catch (e) {} }
  function getPending(app) { try { var p = JSON.parse(localStorage.getItem(PK) || '{}')[app]; if (p && now() - p.t < 3 * 3600e3) return p; } catch (e) {} return null; }
  function clearPending(app) { try { var p = JSON.parse(localStorage.getItem(PK) || '{}'); delete p[app]; localStorage.setItem(PK, JSON.stringify(p)); } catch (e) {} }

  /* 미리보기는 허브로 보내기 좋게 작게 줄여 둬요 */
  var sig = function (u) { return u ? u.length + ':' + u.slice(-48) : ''; };
  function shrink(url) {
    return new Promise(function (res) {
      if (!url || typeof url !== 'string') return res(null);
      if (url.length < 36000 || !/^data:image\//.test(url)) return res(url.length < 400000 ? url : null);
      var im = new Image();
      im.onload = function () {
        try {
          var W = 220, s = Math.min(1, W / (im.naturalWidth || W)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round((im.naturalWidth || W) * s)); c.height = Math.max(1, Math.round((im.naturalHeight || W) * s));
          var x = c.getContext('2d'); x.imageSmoothingEnabled = (im.naturalWidth || 0) > 256; x.drawImage(im, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/webp', 0.72); if (out.indexOf('data:image/webp') !== 0) out = c.toDataURL('image/png');
          res(out.length < 120000 ? out : null);
        } catch (e) { res(null); }
      };
      im.onerror = function () { res(null); };
      im.src = url;
    });
  }

  /* 프로그램의 현재 작업물 목록을 루트 카탈로그와 맞춰요 */
  function syncItems(app, list) {
    list = (list || []).filter(function (x) { return x && x.id != null; });
    return load(app).then(function (st) {
      var old = {}; st.items.forEach(function (i) { old[i.id] = i; });
      var fids = {}; st.folders.forEach(function (f) { fids[f.id] = 1; });
      var pend = getPending(app), usedPending = false, seen = {};
      return Promise.all(list.map(function (x) {
        var id = String(x.id), o = old[id]; seen[id] = 1;
        var rec = {
          key: ikey(app, id), app: app, id: id, title: clean(x.title) || '이름 없음', sub: String(x.sub || '').slice(0, 120),
          created: x.created || (o && o.created) || now(), updated: x.updated || (o && o.updated) || 0,
          folder: o ? o.folder || null : null, thumb: o ? o.thumb || null : null, tsig: o ? o.tsig || '' : ''
        };
        if (!o && pend && pend.folder && (!x.created || x.created >= pend.t - 60e3)) { rec.folder = pend.folder; usedPending = true; }
        if (rec.folder && !fids[rec.folder]) rec.folder = null;
        var s = sig(x.thumb);
        var p = (x.thumb && s !== rec.tsig) ? shrink(x.thumb).then(function (u) { rec.thumb = u; rec.tsig = s; }) : Promise.resolve();
        return p.then(function () {
          var changed = !o || ['title', 'sub', 'created', 'updated', 'folder', 'tsig'].some(function (k) { return (o[k] || null) !== (rec[k] || null); });
          return changed ? rec : null;
        });
      })).then(function (recs) {
        var put = recs.filter(Boolean), del = st.items.filter(function (i) { return !seen[i.id]; }).map(function (i) { return i.key; });
        if (usedPending) clearPending(app);
        if (!put.length && !del.length) return false;
        return write({ items: { put: put, del: del } }).then(function () { notify(); return true; });
      });
    });
  }
  function snapshot() {
    return load(null).then(function (st) {
      st.items.forEach(function (i) { delete i.tsig; });
      return { v: 1, t: now(), folders: st.folders, items: st.items };
    });
  }

  /* ───────── 스타일 (마이페이지 공통 UI) ───────── */
  var CSS = [
    '.tr-x{--tr-bg:rgba(255,255,255,.025);--tr-panel:rgba(255,255,255,.04);--tr-line:rgba(255,255,255,.09);--tr-line2:rgba(255,255,255,.16);--tr-text:inherit;--tr-mute:rgba(236,236,240,.58);--tr-pop:#1e1e24;--tr-pop-line:rgba(255,255,255,.14);',
    '  margin:0 0 16px;font:13px/1.45 "Pretendard","IBM Plex Sans KR","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;color:var(--tr-text);-webkit-user-select:none;user-select:none}',
    'html[data-theme=light] .tr-x{--tr-bg:rgba(0,0,0,.025);--tr-panel:rgba(0,0,0,.035);--tr-line:rgba(0,0,0,.09);--tr-line2:rgba(0,0,0,.16);--tr-mute:rgba(20,20,26,.58);--tr-pop:#fff;--tr-pop-line:rgba(0,0,0,.14)}',
    '.tr-x *{box-sizing:border-box}',
    '.tr-sw{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px}',
    '.tr-hub{display:inline-flex;align-items:center;gap:7px;height:28px;padding:0 11px 0 6px;border-radius:999px;border:1px solid var(--tr-line2);background:var(--tr-panel);color:inherit;text-decoration:none;font-weight:700;font-size:12px;white-space:nowrap}',
    '.tr-hub i{width:18px;height:18px;border-radius:6px;background:conic-gradient(from 210deg,#ff5fa2,#f7c23c,#26d0a8,#8a7dff,#ff5fa2);flex:none}',
    '.tr-hub:hover{border-color:var(--tr-mute)}',
    '.tr-apps{display:flex;gap:4px;flex-wrap:wrap}',
    '.tr-app{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:999px;color:var(--tr-mute);text-decoration:none;font-size:12px;font-weight:600;white-space:nowrap;border:1px solid transparent}',
    '.tr-app b{width:8px;height:8px;border-radius:50%;background:linear-gradient(135deg,var(--a),var(--b))}',
    '.tr-app:hover{color:inherit;background:var(--tr-panel)}',
    '.tr-app.on{color:inherit;border-color:var(--a);background:color-mix(in srgb,var(--a) 12%,transparent)}',
    'span.tr-app.on{cursor:default}',
    '.tr-x.tr-only{margin:0}.tr-x.tr-only .tr-sw{margin:0}',
    '.tr-path{display:flex;align-items:center;gap:6px;min-height:36px;padding:4px 6px 4px 8px;border-radius:12px;border:1px solid var(--tr-line);background:var(--tr-bg)}',
    '.tr-crumbs{display:flex;align-items:center;gap:2px;flex:1;min-width:0;overflow:auto;scrollbar-width:none}',
    '.tr-crumbs::-webkit-scrollbar{display:none}',
    '.tr-cr{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 9px;border-radius:8px;border:0;background:none;color:var(--tr-mute);cursor:pointer;font:inherit;font-weight:600;white-space:nowrap;max-width:200px}',
    '.tr-cr span{overflow:hidden;text-overflow:ellipsis}',
    '.tr-cr:hover{background:var(--tr-panel);color:inherit}.tr-cr.tr-on{color:inherit;cursor:default;background:none}',
    '.tr-cr .tr-dot{width:16px;height:16px;border-radius:5px;background:linear-gradient(135deg,var(--tr-a),var(--tr-b));flex:none}',
    '.tr-sep{color:var(--tr-mute);opacity:.6;flex:none}',
    '.tr-btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--tr-line2);background:var(--tr-panel);color:inherit;cursor:pointer;font:inherit;font-size:12px;font-weight:600;white-space:nowrap}',
    '.tr-btn:hover{border-color:var(--tr-mute)}.tr-btn svg{width:14px;height:14px}',
    '.tr-btn.acc{border-color:transparent;background:linear-gradient(135deg,var(--tr-a),var(--tr-b));color:#16130a}',
    '.tr-dirs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:10px}',
    '.tr-dirs:empty{display:none}',
    '.tr-dir{position:relative;display:flex;align-items:center;gap:10px;min-width:0;height:52px;padding:0 8px 0 12px;border-radius:11px;border:1px solid var(--tr-line);background:var(--tr-bg);cursor:pointer;transition:border-color .15s,background .15s,transform .15s}',
    '.tr-dir:hover{border-color:var(--tr-line2);background:var(--tr-panel)}',
    '.tr-dir.tr-drop,.tr-cr.tr-drop{outline:2px solid var(--tr-a);outline-offset:1px;background:color-mix(in srgb,var(--tr-a) 14%,transparent)}',
    '.tr-dir .tr-dn{flex:1;min-width:0;display:flex;flex-direction:column}',
    '.tr-dir .tr-dn b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.tr-dir .tr-dn small{font-size:11px;color:var(--tr-mute)}',
    '.tr-dir .tr-dmo{width:26px;height:26px;border-radius:7px;border:0;background:none;color:var(--tr-mute);cursor:pointer;display:grid;place-items:center;flex:none}',
    '.tr-dir .tr-dmo:hover{background:var(--tr-panel);color:inherit}.tr-dir .tr-dmo svg{width:15px;height:15px}',
    '.tr-fi{position:relative;width:30px;height:23px;margin-top:4px;flex:none;border-radius:3px 6px 6px 6px;background:linear-gradient(160deg,var(--tr-a),var(--tr-b));box-shadow:0 2px 6px rgba(0,0,0,.25)}',
    '.tr-fi::before{content:"";position:absolute;left:0;top:-4px;width:12px;height:6px;border-radius:3px 3px 0 0;background:var(--tr-a)}',
    '.tr-fi::after{content:"";position:absolute;left:0;right:0;bottom:0;height:16px;border-radius:3px 3px 6px 6px;background:linear-gradient(180deg,rgba(255,255,255,.38),rgba(255,255,255,.12))}',
    '.tr-dir.tr-new{border-style:dashed;color:var(--tr-mute);justify-content:center;gap:6px;padding:0 10px;font-weight:600}',
    '.tr-dir.tr-new:hover{color:inherit;border-color:var(--tr-a)}.tr-dir.tr-new svg{width:15px;height:15px}',
    '.tr-hide{display:none!important}',
    '.tr-card{position:relative}',
    '.tr-card.tr-drag{opacity:.45}',
    '.tr-mv{position:absolute;right:7px;top:7px;z-index:4;width:26px;height:26px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(12,12,16,.66);color:#fff;display:grid;place-items:center;cursor:pointer;opacity:0;transition:opacity .15s;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',
    '.tr-mv svg{width:14px;height:14px}',
    '.tr-card:hover .tr-mv,.tr-mv:focus-visible{opacity:1}',
    '@media (hover:none){.tr-mv{opacity:.9}}',
    '.tr-in{display:inline-flex;align-items:center;gap:4px;margin-top:2px;font-size:10.5px;color:var(--tr-mute,#999);max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}',
    '.tr-empty{grid-column:1/-1;padding:34px 16px;border:1px dashed rgba(127,127,140,.35);border-radius:14px;text-align:center;color:rgba(160,160,170,.9);font-size:13px}',
    '.tr-empty b{display:block;color:inherit;font-size:14px;margin-bottom:4px}',
    /* 팝업 · 대화상자 */
    '.tr-pop{position:fixed;z-index:10050;min-width:200px;max-width:min(320px,calc(100vw - 16px));max-height:min(60vh,420px);overflow:auto;padding:5px;border-radius:12px;background:var(--tr-pop,#1e1e24);color:var(--tr-popfg,#ececf0);border:1px solid var(--tr-pop-line,rgba(255,255,255,.14));box-shadow:0 16px 40px rgba(0,0,0,.45);font:13px/1.4 "Pretendard","IBM Plex Sans KR","Noto Sans KR",system-ui,sans-serif}',
    'html[data-theme=light] .tr-pop{--tr-pop:#fff;--tr-popfg:#16161b;--tr-pop-line:rgba(0,0,0,.14)}',
    '.tr-pop h4{margin:4px 8px 6px;font-size:11.5px;font-weight:700;opacity:.6}',
    '.tr-pop button{display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;border:0;border-radius:7px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}',
    '.tr-pop button:hover{background:rgba(127,127,140,.16)}.tr-pop button.tr-dg{color:#ff7b7b}.tr-pop button.tr-on{font-weight:700}',
    '.tr-pop button:disabled{opacity:.4;cursor:default}',
    '.tr-pop button .tr-pfi{width:15px;height:11px;border-radius:2px 3px 3px 3px;background:linear-gradient(160deg,var(--tr-a),var(--tr-b));flex:none}',
    '.tr-pop hr{border:0;border-top:1px solid var(--tr-pop-line,rgba(255,255,255,.14));margin:4px 6px}',
    '.tr-pop svg{width:15px;height:15px;flex:none}',
    '.tr-modal{position:fixed;inset:0;z-index:10060;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.5);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}',
    '.tr-dlg{width:min(380px,100%);padding:18px;border-radius:16px;background:var(--tr-pop,#1e1e24);color:var(--tr-popfg,#ececf0);border:1px solid var(--tr-pop-line,rgba(255,255,255,.14));box-shadow:0 24px 60px rgba(0,0,0,.5);font:13.5px/1.5 "Pretendard","IBM Plex Sans KR","Noto Sans KR",system-ui,sans-serif}',
    'html[data-theme=light] .tr-dlg{--tr-pop:#fff;--tr-popfg:#16161b;--tr-pop-line:rgba(0,0,0,.14)}',
    '.tr-dlg h3{margin:0 0 4px;font-size:16px;color:inherit}.tr-dlg p{margin:0 0 12px;opacity:.7;font-size:12.5px}',
    '.tr-dlg input{width:100%;height:38px;padding:0 12px;border-radius:9px;border:1px solid var(--tr-pop-line,rgba(255,255,255,.14));background:rgba(127,127,140,.1);color:inherit;font:inherit;outline:0}',
    '.tr-dlg input:focus{border-color:var(--tr-a)}',
    '.tr-dlg .tr-ft{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}',
    '.tr-dlg .tr-ft button{height:34px;padding:0 14px;border-radius:9px;border:1px solid var(--tr-pop-line,rgba(255,255,255,.14));background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}',
    '.tr-dlg .tr-ft button.tr-ok{border-color:transparent;background:linear-gradient(135deg,var(--tr-a),var(--tr-b));color:#16130a}',
    '.tr-dlg .tr-ft button.tr-dg{border-color:transparent;background:#e5484d;color:#fff}',
    '.tr-toast{position:fixed;left:50%;bottom:24px;z-index:10070;transform:translate(-50%,10px);padding:9px 16px;border-radius:99px;background:#f4f4f5;color:#111;font:600 13px system-ui,sans-serif;opacity:0;pointer-events:none;transition:.2s;max-width:calc(100vw - 24px)}',
    '.tr-toast.on{opacity:1;transform:translate(-50%,0)}'
  ].join('\n');
  function css() { if (document.getElementById('tr-css')) return; var s = document.createElement('style'); s.id = 'tr-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  var IC = {
    folderPlus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10.5v5M9.5 13h5"/></svg>',
    folderMv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 13h6M13.5 10.5 16 13l-2.5 2.5"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
  };

  /* ───────── 작은 UI 도구 ───────── */
  var popEl = null;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
  function pop(anchor, html, onClick, vars) {
    closePop(); css();
    var m = document.createElement('div'); m.className = 'tr-pop'; m.innerHTML = html;
    if (vars) m.setAttribute('style', vars);
    document.body.appendChild(m); popEl = m;
    var r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
    var w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + 6 + h > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    m.addEventListener('click', function (e) { var b = e.target.closest('button[data-v]'); if (!b || b.disabled) return; closePop(); onClick(b.getAttribute('data-v')); });
    return m;
  }
  document.addEventListener('pointerdown', function (e) { if (popEl && !popEl.contains(e.target) && !e.target.closest('[data-tr-pop]')) closePop(); }, true);
  addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
  addEventListener('scroll', closePop, true);

  function dialog(o, vars) {
    css();
    return new Promise(function (res) {
      var m = document.createElement('div'); m.className = 'tr-modal'; if (vars) m.setAttribute('style', vars);
      m.innerHTML = '<form class="tr-dlg"><h3>' + esc(o.title) + '</h3>' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') +
        (o.input ? '<input maxlength="60" autocomplete="off" spellcheck="false">' : '') +
        '<div class="tr-ft"><button type="button" data-x>취소</button><button type="submit" class="' + (o.danger ? 'tr-dg' : 'tr-ok') + '">' + esc(o.ok || '확인') + '</button></div></form>';
      document.body.appendChild(m);
      var inp = m.querySelector('input'), done = function (v) { m.remove(); res(v); };
      if (inp) { inp.value = o.value || ''; setTimeout(function () { inp.focus(); inp.select(); }, 20); } else setTimeout(function () { m.querySelector('[type=submit]').focus(); }, 20);
      m.querySelector('form').onsubmit = function (e) { e.preventDefault(); if (inp) { var v = clean(inp.value); if (!v) { inp.focus(); return; } done(v); } else done(true); };
      m.querySelector('[data-x]').onclick = function () { done(null); };
      m.addEventListener('click', function (e) { if (e.target === m) done(null); });
      m.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
    });
  }
  var tT; function toast(msg) { css(); var t = document.querySelector('.tr-toast'); if (!t) { t = document.createElement('div'); t.className = 'tr-toast'; document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { t.classList.remove('on'); }, 2200); }

  /* ───────── 프로그램 전환 줄 (허브 · 네 프로그램) ─────────
     다른 프로그램과 허브는 새 창으로 열어요. 지금 프로그램은 currentHref 가 있으면 그 주소(새 창), 없으면 표시만 해요. */
  function switcherHTML(cur, currentHref) {
    var nw = ' target="_blank" rel="noopener"';
    return '<div class="tr-sw"><a class="tr-hub" href="' + HUB_URL + '"' + nw + ' title="모든 프로그램의 작업물을 한곳에서 관리해요 (새 창)"><i></i>Thaniya 통합 허브</a><nav class="tr-apps" aria-label="Thaniya 프로그램">' +
      ORDER.map(function (k) {
        var a = APPS[k], st = ' style="--a:' + a.a + ';--b:' + a.b + '"';
        if (k === cur && !currentHref) return '<span class="tr-app on" aria-current="page"' + st + '><b></b>' + esc(a.short) + '</span>';
        var href = k === cur ? currentHref : a.base + a.mypage;
        return '<a class="tr-app' + (k === cur ? ' on' : '') + '"' + st + ' href="' + esc(href) + '"' + nw + ' title="' + esc(a.name) + ' 마이페이지 (새 창)"><b></b>' + esc(a.short) + '</a>';
      }).join('') + '</nav></div>';
  }
  function switcher(host, opt) {
    opt = opt || {}; css(); host = $(host); if (!host) return null;
    var app = APPS[opt.app] || null, el = document.createElement('div');
    el.className = 'tr-x tr-only'; if (app) el.setAttribute('style', '--tr-a:' + app.a + ';--tr-b:' + app.b);
    el.innerHTML = switcherHTML(app ? app.key : null, opt.currentHref || null);
    host.appendChild(el); return el;
  }

  /* ───────── 마이페이지에 폴더 탐색기 붙이기 ───────── */
  var M = null;   // 현재 마운트 상태
  function $(s, r) { return typeof s === 'string' ? (r || document).querySelector(s) : s; }
  function qs() { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; }, has: function () { return false; } }; } }
  function curKey(app) { return 'thaniya-root.cur.' + app; }

  function mount(cfg) {
    css();
    var app = APPS[cfg.app]; if (!app) throw new Error('알 수 없는 프로그램: ' + cfg.app);
    var grid = $(cfg.grid); if (!grid) return null;
    var q = qs();
    M = { cfg: cfg, app: app, grid: grid, st: { folders: [], items: [] }, cur: null, ready: false };
    var vars = '--tr-a:' + app.a + ';--tr-b:' + app.b;
    M.vars = vars;

    var root = document.createElement('section'); root.className = 'tr-x'; root.setAttribute('style', vars);
    root.innerHTML = switcherHTML(app.key, null) +
      '<div class="tr-path"><div class="tr-crumbs"></div><button type="button" class="tr-btn" data-k="mkdir">' + IC.folderPlus + '새 폴더</button></div>' +
      '<div class="tr-dirs"></div>';
    var anchor = $(cfg.before) || grid;
    anchor.parentNode.insertBefore(root, anchor);
    M.root = root; M.crumbs = root.querySelector('.tr-crumbs'); M.dirs = root.querySelector('.tr-dirs');

    var startF = q.get('folder');
    if (startF == null) { try { startF = sessionStorage.getItem(curKey(app.key)); } catch (e) {} }
    M.cur = startF && startF !== 'root' ? startF : null;

    root.querySelector('[data-k=mkdir]').onclick = function () { mkdirUI(); };
    M.crumbs.addEventListener('click', function (e) { var b = e.target.closest('[data-f]'); if (b && !b.classList.contains('tr-on')) go(b.getAttribute('data-f') || null); });
    M.dirs.addEventListener('click', function (e) {
      var mo = e.target.closest('.tr-dmo'), d = e.target.closest('.tr-dir');
      if (!d) return;
      if (d.classList.contains('tr-new')) return mkdirUI();
      if (mo) { e.stopPropagation(); return dirMenu(d.getAttribute('data-f'), mo); }
      go(d.getAttribute('data-f'));
    });
    M.dirs.addEventListener('contextmenu', function (e) { var d = e.target.closest('.tr-dir[data-f]'); if (!d) return; e.preventDefault(); dirMenu(d.getAttribute('data-f'), { x: e.clientX, y: e.clientY }); });
    dnd(root, grid);

    /* 새로 만들기 버튼 → 지금 폴더를 기억 */
    if (cfg.newButtons) document.addEventListener('click', function (e) { if (e.target.closest(cfg.newButtons)) setPending(app.key, M.cur); }, true);
    /* 검색할 때는 모든 폴더에서 찾아요 */
    var sInput = $(cfg.search); if (sInput) sInput.addEventListener('input', function () { schedule(); });
    M.search = sInput;

    /* 카드가 다시 그려지면 자동으로 정리 */
    var mo = new MutationObserver(function () { if (!M.busy) schedule(); });
    mo.observe(grid, { childList: true });
    if (bc) bc.onmessage = function () { reload(); };

    reload();   /* 첫 동기화는 프로그램이 목록을 다 읽은 뒤 ThaniyaRoot.refresh() 를 부르면 해요 */
    return M;
  }
  function cleanUrl() {
    try {
      var u = new URL(location.href); u.searchParams.delete('open'); u.searchParams.delete('new');
      if (M.cur) u.searchParams.set('folder', M.cur); else u.searchParams.delete('folder');
      history.replaceState(history.state, '', u.pathname + (u.search ? u.search : '') + u.hash);
    } catch (e) {}
  }
  /* items() 가 null 을 돌려주면 아직 목록을 못 읽은 것 → 동기화하지 않아요 (폴더 정보가 지워지지 않게) */
  function listNow() { try { return M.cfg.items ? M.cfg.items() : null; } catch (e) { return null; } }
  function sync() {
    if (!M) return Promise.resolve();
    var l = listNow();
    var p = Array.isArray(l) ? syncItems(M.app.key, l) : Promise.resolve();
    return p.catch(function (e) { console.warn('[ThaniyaRoot] sync', e); }).then(reload).then(function () { if (!M.ready && Array.isArray(l)) { M.ready = true; firstRun(l); } });
  }
  /* 허브에서 넘어온 주소 처리: ?open=<id> 편집 열기 · ?new=1 이 폴더에 새로 만들기 */
  function firstRun(l) {
    var q = qs(), openId = q.get('open'), wantNew = q.get('new') === '1', cfg = M.cfg;
    cleanUrl();
    if (openId && cfg.open) {
      if (l.some(function (x) { return String(x.id) === openId; })) cfg.open(openId);
      else toast('작업물을 찾지 못했어요 — 지워졌을 수 있어요');
    } else if (wantNew && cfg.onNew) { setPending(M.app.key, M.cur); setTimeout(function () { cfg.onNew(M.cur); }, 60); }
  }
  function reload() {
    if (!M) return Promise.resolve();
    return load(M.app.key).then(function (st) { M.st = st; }).catch(function (e) { console.warn('[ThaniyaRoot] load', e); })
      .then(function () { if (M.cur && !folderById(M.st, M.cur)) M.cur = null; draw(); });
  }
  var schT = 0; function schedule() { cancelAnimationFrame(schT); schT = requestAnimationFrame(decorate); }
  function go(f) { M.cur = f || null; try { sessionStorage.setItem(curKey(M.app.key), M.cur || 'root'); } catch (e) {} cleanUrl(); draw(); if (M.cfg.onFolder) M.cfg.onFolder(M.cur); }

  function draw() {
    if (!M) return;
    var st = M.st, app = M.app, path = M.cur ? pathOf(st, M.cur) : [];
    var h = '<button type="button" class="tr-cr' + (path.length ? '' : ' tr-on') + '" data-f="" data-drop=""><i class="tr-dot"></i><span>' + esc(app.short) + ' 전체</span></button>';
    path.forEach(function (f, i) { h += '<span class="tr-sep">' + IC.chev + '</span><button type="button" class="tr-cr' + (i === path.length - 1 ? ' tr-on' : '') + '" data-f="' + esc(f.id) + '" data-drop="' + esc(f.id) + '"><span>' + esc(f.name) + '</span></button>'; });
    M.crumbs.innerHTML = h;
    var searching = M.search && M.search.value.trim();
    var kids = searching ? [] : children(st, app.key, M.cur);
    M.dirs.innerHTML = kids.map(function (f) {
      var n = countDeep(st, app.key, f.id), sub = children(st, app.key, f.id).length;
      return '<div class="tr-dir" draggable="true" data-f="' + esc(f.id) + '" data-drop="' + esc(f.id) + '" title="' + esc(f.name) + ' 열기"><span class="tr-fi"></span><span class="tr-dn"><b>' + esc(f.name) + '</b><small>' +
        (n ? app.unit + ' ' + n + '개' : '비어 있음') + (sub ? ' · 폴더 ' + sub + '개' : '') + '</small></span><button type="button" class="tr-dmo" data-tr-pop title="폴더 메뉴">' + IC.more + '</button></div>';
    }).join('') + (searching ? '' : '');
    decorate();
  }

  /* 카드 정리: 지금 폴더의 작업물만 보이게 + 끌어서 옮기기 + 폴더 이동 버튼 */
  function decorate() {
    if (!M) return;
    M.busy = true;
    try {
      var cfg = M.cfg, grid = M.grid, st = M.st, app = M.app;
      var searching = M.search && M.search.value.trim();
      var map = {}; st.items.forEach(function (i) { map[i.id] = i.folder || null; });
      var cards = grid.querySelectorAll(cfg.card), vis = 0, total = 0;
      Array.prototype.forEach.call(cards, function (c) {
        var id = cfg.idOf(c); if (id == null) return; id = String(id); total++;
        c.classList.add('tr-card'); c.setAttribute('data-tr-id', id);
        if (!c.hasAttribute('draggable')) c.setAttribute('draggable', 'true');
        Array.prototype.forEach.call(c.querySelectorAll('img,a'), function (x) { x.setAttribute('draggable', 'false'); });
        var f = map.hasOwnProperty(id) ? map[id] : null;
        var show = searching || f === M.cur || (!map.hasOwnProperty(id) && !M.cur);
        c.classList.toggle('tr-hide', !show); if (show) vis++;
        var host = (cfg.mvHost && c.querySelector(cfg.mvHost)) || c;
        var mv = c.querySelector('.tr-mv');
        if (!mv) { mv = document.createElement('button'); mv.type = 'button'; mv.className = 'tr-mv'; mv.setAttribute('data-tr-pop', ''); mv.title = '폴더로 옮기기'; mv.innerHTML = IC.folderMv; host.appendChild(mv); }
        var tag = c.querySelector('.tr-in');
        if (searching && f) {
          var p = pathOf(st, f).map(function (x) { return x.name; }).join(' / ');
          if (!tag) { tag = document.createElement('span'); tag.className = 'tr-in'; var b = (cfg.tagHost && c.querySelector(cfg.tagHost)) || c; b.appendChild(tag); }
          tag.textContent = '📁 ' + p;
        } else if (tag) tag.remove();
      });
      var old = grid.querySelector(':scope > .tr-empty'); if (old) old.remove();
      if (total && !vis && !searching && (M.cur || children(st, app.key, M.cur).length)) {
        var e = document.createElement('div'); e.className = 'tr-empty';
        e.innerHTML = M.cur ? '<b>이 폴더는 비어 있어요</b>카드를 이 화면의 폴더로 끌어다 놓거나, 카드의 📁 버튼으로 옮겨 보세요. 여기서 새로 만들면 이 폴더에 들어가요.'
          : '<b>폴더 밖에 있는 ' + app.unit + '이 없어요</b>위 폴더를 눌러 들어가 보세요.';
        grid.appendChild(e);
      }
    } finally { M.busy = false; }
  }

  function itemIdsFromCard(el) { var id = el.getAttribute('data-tr-id'); if (!id) return []; var sel = M.cfg.selected ? M.cfg.selected() : null; return sel && sel.length > 1 && sel.indexOf(id) >= 0 ? sel : [id]; }
  function dnd(root, grid) {
    var drag = null;
    grid.addEventListener('dragstart', function (e) {
      var c = e.target.closest && e.target.closest('.tr-card'); if (!c) return;
      drag = { items: itemIdsFromCard(c) }; c.classList.add('tr-drag');
      try { e.dataTransfer.setData('text/x-thaniya-item', drag.items.join(',')); e.dataTransfer.effectAllowed = 'move'; } catch (x) {}
    });
    grid.addEventListener('dragend', function (e) { var c = e.target.closest && e.target.closest('.tr-card'); if (c) c.classList.remove('tr-drag'); drag = null; clearDrop(); });
    root.addEventListener('dragstart', function (e) { var d = e.target.closest && e.target.closest('.tr-dir[data-f]'); if (!d) return; drag = { dir: d.getAttribute('data-f') }; try { e.dataTransfer.setData('text/x-thaniya-dir', drag.dir); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
    root.addEventListener('dragend', function () { drag = null; clearDrop(); });
    function clearDrop() { Array.prototype.forEach.call(root.querySelectorAll('.tr-drop'), function (x) { x.classList.remove('tr-drop'); }); }
    root.addEventListener('dragover', function (e) {
      if (!drag) return; var t = e.target.closest('[data-drop]'); if (!t) return;
      e.preventDefault(); e.stopPropagation(); try { e.dataTransfer.dropEffect = 'move'; } catch (x) {}
      if (!t.classList.contains('tr-drop')) { clearDrop(); t.classList.add('tr-drop'); }
    });
    root.addEventListener('dragleave', function (e) { var t = e.target.closest('[data-drop]'); if (t && !t.contains(e.relatedTarget)) t.classList.remove('tr-drop'); });
    root.addEventListener('drop', function (e) {
      if (!drag) return; var t = e.target.closest('[data-drop]'); if (!t) return;
      e.preventDefault(); e.stopPropagation(); clearDrop();
      var to = t.getAttribute('data-drop') || null, d = drag; drag = null;
      if (d.items) moveItems(d.items, to); else if (d.dir && d.dir !== to) moveDir(d.dir, to);
    });
    /* 카드 오른쪽 클릭 → 드롭다운 메뉴 (프로그램의 「더 보기」 메뉴를 그 자리에 열어요) */
    grid.addEventListener('contextmenu', function (e) {
      if (e.defaultPrevented || e.target.closest('input,textarea,[contenteditable]')) return;
      var c = e.target.closest('.tr-card'); if (!c) return;
      var id = c.getAttribute('data-tr-id'); e.preventDefault(); closePop();
      var x = e.clientX, y = e.clientY, pt = { x: x, y: y,
        getBoundingClientRect: function () { return { left: x, right: x + 200, top: y, bottom: y, width: 200, height: 0 }; },
        setAttribute: function () {}, removeAttribute: function () {}, focus: function () {} };
      if (M.cfg.menu) { M.cfg.menu(id, pt, e); return; }
      var cur = M.st.items.filter(function (i) { return i.id === id; }).map(function (i) { return i.folder || null; })[0];
      pop(pt, (M.cfg.open ? '<button data-v="open">' + IC.edit + '열기</button>' : '') + '<button data-v="mv">' + IC.folderMv + '폴더로 옮기기</button>', function (v) {
        if (v === 'open') M.cfg.open(id);
        if (v === 'mv') pickFolder(pt, { current: cur === undefined ? null : cur }).then(function (f) { if (f !== undefined) moveItems(itemIdsFromCard(c), f); });
      }, M.vars);
    });
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('.tr-mv'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      var c = b.closest('.tr-card'); pickFolder(b, { exclude: null, current: M.st.items.filter(function (i) { return i.id === c.getAttribute('data-tr-id'); }).map(function (i) { return i.folder || null; })[0] })
        .then(function (f) { if (f !== undefined) moveItems(itemIdsFromCard(c), f); });
    }, true);
  }

  /* 폴더 고르기 팝업 → Promise<folderId|null|undefined(취소)> */
  function pickFolder(anchor, opt) {
    opt = opt || {};
    var st = M.st, app = M.app, ex = opt.exclude ? [opt.exclude].concat(descendants(st, opt.exclude)) : [];
    var rows = [], walk = function (p, d) { children(st, app.key, p).forEach(function (f) { if (ex.indexOf(f.id) >= 0) return; rows.push({ f: f, d: d }); walk(f.id, d + 1); }); };
    walk(null, 0);
    var cur = opt.current === undefined ? undefined : opt.current;
    var h = '<h4>어디로 옮길까요?</h4><button data-v="" ' + (cur === null ? 'class="tr-on" disabled' : '') + '><span class="tr-pfi" style="opacity:.55"></span>' + esc(app.short) + ' 전체 (맨 위)</button>' +
      rows.map(function (r) { return '<button data-v="' + esc(r.f.id) + '" style="padding-left:' + (9 + r.d * 16) + 'px"' + (cur === r.f.id ? ' class="tr-on" disabled' : '') + '><span class="tr-pfi"></span>' + esc(r.f.name) + '</button>'; }).join('') +
      '<hr><button data-v="__new">' + IC.folderPlus + '새 폴더 만들어 옮기기</button>';
    return new Promise(function (res) {
      var done = false;
      var m = pop(anchor, h, function (v) {
        done = true;
        if (v === '__new') { mkdirUI(M.cur).then(function (id) { res(id || undefined); }); return; }
        res(v || null);
      }, M.vars);
      var obs = new MutationObserver(function () { if (!document.body.contains(m)) { obs.disconnect(); if (!done) res(undefined); } });
      obs.observe(document.body, { childList: true });
    });
  }
  function dirMenu(id, anchor) {
    var f = folderById(M.st, id); if (!f) return;
    pop(anchor, '<h4>' + esc(f.name) + '</h4><button data-v="open">' + IC.open + '열기</button><button data-v="ren">' + IC.edit + '이름 바꾸기</button><button data-v="mv">' + IC.folderMv + '다른 폴더로 옮기기</button>' +
      (f.parent ? '<button data-v="up">' + IC.up + '한 단계 위로</button>' : '') + '<hr><button data-v="del" class="tr-dg">' + IC.trash + '폴더 삭제</button>', function (v) {
      if (v === 'open') go(id);
      if (v === 'ren') dialog({ title: '폴더 이름 바꾸기', input: true, value: f.name, ok: '바꾸기' }, M.vars).then(function (n) { if (n) ops([{ op: 'rename', id: id, name: n }]).then(function () { toast('이름을 바꿨어요'); }); });
      if (v === 'up') moveDir(id, (folderById(M.st, f.parent) || {}).parent || null);
      if (v === 'mv') pickFolder(anchor.getBoundingClientRect ? anchor : M.dirs, { exclude: id, current: f.parent || null }).then(function (t) { if (t !== undefined) moveDir(id, t); });
      if (v === 'del') {
        var n = countDeep(M.st, M.app.key, id);
        dialog({ title: '"' + f.name + '" 폴더를 지울까요?', text: n ? '안에 있는 ' + M.app.unit + ' ' + n + '개와 폴더는 지워지지 않고 한 단계 위로 옮겨져요.' : '빈 폴더예요.', ok: '폴더 삭제', danger: true }, M.vars)
          .then(function (ok) { if (ok) ops([{ op: 'rmdir', id: id }]).then(function () { toast('폴더를 지웠어요'); }); });
      }
    }, M.vars);
  }
  function mkdirUI(parent) {
    parent = parent === undefined ? M.cur : parent;
    return dialog({ title: '새 폴더', text: (parent ? '"' + (folderById(M.st, parent) || {}).name + '" 안에' : M.app.short + ' 맨 위에') + ' 폴더를 만들어요.', input: true, value: '새 폴더', ok: '만들기' }, M.vars)
      .then(function (n) { if (!n) return null; var id = uid(); return ops([{ op: 'mkdir', id: id, app: M.app.key, parent: parent, name: n }]).then(function () { toast('"' + n + '" 폴더를 만들었어요'); return id; }); });
  }
  function ops(list) { return applyOps(list, M ? M.app.key : null).then(function (n) { return reload().then(function () { return n; }); }).catch(function (e) { toast('저장하지 못했어요: ' + (e && e.message || e)); }); }
  function moveItems(ids, to) {
    if (!ids || !ids.length) return Promise.resolve(0);
    return ops(ids.map(function (id) { return { op: 'mv', app: M.app.key, item: String(id), folder: to || null }; })).then(function (n) {
      if (n) toast((ids.length > 1 ? ids.length + '개를 ' : '') + (to ? '"' + ((folderById(M.st, to) || {}).name || '폴더') + '"(으)로' : '맨 위로') + ' 옮겼어요');
      if (M.cfg.onMoved) M.cfg.onMoved(ids, to);
      return n;
    });
  }
  function moveDir(id, to) { return ops([{ op: 'mvdir', id: id, parent: to || null }]).then(function (n) { if (!n) toast('그 폴더로는 옮길 수 없어요'); }); }

  window.ThaniyaRoot = {
    APPS: APPS, ORDER: ORDER, HUB_URL: HUB_URL, BRIDGE_URL: BRIDGE_URL, HUB_ORIGINS: HUB_ORIGINS,
    /* 순수 함수 (허브 · 브리지 공용) */
    tree: { folderById: folderById, children: children, itemsIn: itemsIn, pathOf: pathOf, descendants: descendants, countDeep: countDeep, applyOp: applyOp, uid: uid, ikey: ikey },
    /* 저장소 */
    load: load, applyOps: applyOps, syncItems: syncItems, snapshot: snapshot, setPending: setPending,
    /* 마이페이지 */
    mount: mount,
    switcher: switcher,
    refresh: (function () { var t = 0, w = null, r = null; return function () { clearTimeout(t); if (!w) w = new Promise(function (res) { r = res; }); t = setTimeout(function () { var rr = r; w = null; r = null; sync().then(rr); }, 250); return w; }; })(),
    current: function () { return M ? M.cur : null; },
    go: function (f) { if (M) go(f); },
    folderOf: function (id) { if (!M) return null; var it = M.st.items.filter(function (i) { return i.id === String(id); })[0]; return it ? it.folder || null : null; },
    /* 지금 화면(폴더 · 검색)에 보이는 작업물인지 — 「모두 선택」 등에 써요 */
    isVisible: function (id) { if (!M) return true; var c = M.grid.querySelector('[data-tr-id="' + String(id).replace(/"/g, '\\"') + '"]'); return c ? !c.classList.contains('tr-hide') : (M.search && M.search.value.trim()) || this.folderOf(id) === M.cur; },
    pickFolder: function (anchor, opt) { return M ? pickFolder(anchor, opt) : Promise.resolve(undefined); },
    moveItems: function (ids, to) { return M ? moveItems(ids, to) : Promise.resolve(0); },
    toast: toast, dialog: dialog, css: css, esc: esc
  };
})();

/* motion3d.js — Thaniya Engine 3D 모션 (Motion3D)
   3D 게임 오브젝트(그리고 그 자식 부위)를 손쉽게 움직이게 하는 컴포넌트 · 모션 창.
   · 컴포넌트: o.props.motion3 = {clip, speed, amount, auto, fade}
       clip  = 프리셋 키(idle · walk · run · jump · wave · attack · spin · float · dance · nod · hit · fall) 또는 내 모션 id(mo_…)
       speed = 재생 빠르기 배율 · amount = 동작 크기(세기) 배율 · auto = 플레이를 시작하면 바로 재생 · fade = 바꿀 때 섞는 시간(초)
   · 부위: 자식 오브젝트의 props.part = root|body|head|armL|armR|legL|legR|tail|item (비어 있으면 이름으로 짐작: 머리 · 몸통 · 왼팔 …)
   · 내 모션(키프레임): P.motions = [{id, name, len(초), loop, smooth, tracks:{부위:[{t, dx,dy,dz, rx,ry,rz}]}}]
       값은 모델(루트)의 축 기준: 이동(칸) · 회전(°, X 앞뒤로 숙이기 · Y 좌우로 돌기 · Z 옆으로 들기)
   · 그리기: 휴식 자세(저장된 위치 · 회전)는 바꾸지 않고, 그릴 때만 관절(부위의 위 · 아래 끝)을 축으로 돌려 그림 → 콜라이더 · 물리는 그대로
   · 스크립트: GetComponent<Motion3D>() → Play("Walk") · CrossFade("Run", 0.2f) · Stop() · speed · amount · clip · isPlaying · time
   window.MOTION3D = {use, ROLES, PRESETS, list, nameOf, find, partOf, matrices, tick, reset, proxy, preview, isPreview, openWindow, closeWindow, humanoid, fromPreset, normMotion, evalPose} */
(function(){
'use strict';
if(window.MOTION3D)return;
let H={};                                   /* 엔진이 넘겨주는 함수들 (use) */
const T=(s,v)=>window.TI18N?TI18N.t(s,v):String(s).replace(/\{(\w+)\}/g,(x,k)=>v&&k in v?v[k]:x);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const D2R=Math.PI/180,TAU=Math.PI*2;
/* ---------------- 부위 ---------------- */
const ROLES=[['root','전체 (루트)','Root'],['body','몸통','Body'],['head','머리','Head'],['armL','왼팔','Left arm'],['armR','오른팔','Right arm'],['legL','왼다리','Left leg'],['legR','오른다리','Right leg'],['tail','꼬리','Tail'],['item','손에 든 것','Held item']];
const ROLE_SET=new Set(ROLES.map(r=>r[0]));
const ROLE_N=k=>{const r=ROLES.find(x=>x[0]===k);return r?r[1]:k};
const CH=['dx','dy','dz','rx','ry','rz'];
/* 이름으로 부위 짐작 */
function guessPart(name){
  const s=String(name||'').toLowerCase().replace(/\s+/g,'');
  const L=/(왼|좌|left|_l$|\.l$|l$)/.test(s),R=/(오른|우측|right|_r$|\.r$|r$)/.test(s);
  if(/머리|얼굴|head|face/.test(s))return'head';
  if(/팔|arm|hand|손/.test(s))return R&&!/왼|left/.test(s)?'armR':L?'armL':null;
  if(/다리|leg|foot|발/.test(s))return R&&!/왼|left/.test(s)?'legR':L?'legL':null;
  if(/몸통|몸|body|torso|chest|가슴/.test(s))return'body';
  if(/꼬리|tail/.test(s))return'tail';
  if(/무기|칼|검|sword|weapon|item|도구/.test(s))return'item';
  return null;
}
function partOf(o){const p=o&&o.props&&o.props.part;if(p&&ROLE_SET.has(p))return p;if(p==='none')return null;return guessPart(o&&o.name)}

/* ---------------- 프리셋 모션 ----------------
   f(t: 0~len 초, a: 세기) → {부위:{dx,dy,dz,rx,ry,rz}} · once = 한 번만 (끝나면 직전 반복 모션으로 돌아감) · hold = 마지막 자세로 멈춤 */
const S=Math.sin,C=Math.cos;
const ease=x=>x*x*(3-2*x);
const PRESETS={
  idle:{n:'대기',en:'Idle',len:2.4,loop:true,f:(t,a)=>{const w=t/2.4*TAU;return{
    body:{dy:.02*a*S(w),rx:1.5*a*S(w)},head:{rx:-2*a*S(w),ry:4*a*S(w*.5)},
    armL:{rz:-(3+2*S(w))*a},armR:{rz:(3+2*S(w))*a},root:{dy:.012*a*S(w)}}}},
  walk:{n:'걷기',en:'Walk',len:.9,loop:true,f:(t,a)=>{const w=t/.9*TAU,s=S(w);return{
    legL:{rx:-28*a*s},legR:{rx:28*a*s},armL:{rx:24*a*s,rz:-4*a},armR:{rx:-24*a*s,rz:4*a},
    root:{dy:.05*a*Math.abs(C(w))},body:{ry:5*a*s},head:{ry:-3*a*s}}}},
  run:{n:'달리기',en:'Run',len:.55,loop:true,f:(t,a)=>{const w=t/.55*TAU,s=S(w);return{
    legL:{rx:-52*a*s},legR:{rx:52*a*s},armL:{rx:48*a*s,rz:-10*a},armR:{rx:-48*a*s,rz:10*a},
    root:{dy:.11*a*Math.abs(C(w))},body:{rx:12*a,ry:8*a*s},head:{rx:-8*a}}}},
  jump:{n:'점프',en:'Jump',len:.9,once:true,f:(t,a)=>{const x=t/.9;
    const crouch=x<.18?ease(x/.18):x<.3?1-ease((x-.18)/.12):x>.85?ease((x-.85)/.15)*(1-x)*6:0;
    const air=x>=.25&&x<=.85?S((x-.25)/.6*Math.PI):0;
    return{root:{dy:(-.14*crouch+.75*air)*a},legL:{rx:(-25*air+30*crouch)*a},legR:{rx:(-25*air+30*crouch)*a},
      armL:{rx:-150*air*a,rz:-15*air*a},armR:{rx:-150*air*a,rz:15*air*a},body:{rx:(12*crouch-6*air)*a}}}},
  wave:{n:'손 흔들기',en:'Wave',len:1.1,loop:true,f:(t,a)=>{const w=t/1.1*TAU;return{
    armR:{rz:(150+22*S(w*2))*a},armL:{rz:-4*a},head:{rz:-6*a*S(w),ry:6*a},body:{rz:-3*a}}}},
  attack:{n:'공격',en:'Attack',len:.6,once:true,f:(t,a)=>{const x=t/.6;
    const up=x<.35?ease(x/.35):x<.5?1-ease((x-.35)/.15)*1.4:-.4+.4*ease((x-.5)/.5);
    return{armR:{rx:-160*up*a},body:{ry:(-20*up)*a,rx:(x>.35&&x<.7?10:0)*a},armL:{rx:20*up*a},head:{ry:10*up*a}}}},
  spin:{n:'회전',en:'Spin',len:1.2,loop:true,f:(t,a)=>({root:{ry:360*(t/1.2)*Math.sign(a||1)}})},
  float:{n:'둥실',en:'Float',len:2.6,loop:true,f:(t,a)=>{const w=t/2.6*TAU;return{
    root:{dy:.18*a*(1+S(w))/2+.05*a,rz:4*a*S(w),rx:3*a*S(w*.5)},armL:{rz:-(20+10*S(w))*a},armR:{rz:(20+10*S(w))*a},legL:{rx:10*a},legR:{rx:-6*a}}}},
  dance:{n:'춤',en:'Dance',len:1.2,loop:true,f:(t,a)=>{const w=t/1.2*TAU,s=S(w);return{
    root:{dy:.08*a*Math.abs(S(w*2))},body:{ry:22*a*s,rz:6*a*S(w*2)},head:{rz:-12*a*s},
    armL:{rz:-(90+50*s)*a},armR:{rz:(90-50*s)*a},legL:{rx:-18*a*Math.max(0,s)},legR:{rx:-18*a*Math.max(0,-s)}}}},
  nod:{n:'끄덕이기',en:'Nod',len:.8,once:true,f:(t,a)=>{const x=t/.8;return{head:{rx:22*a*Math.abs(S(x*TAU))*(1-x*.3)}}}},
  hit:{n:'맞음',en:'Hit',len:.45,once:true,f:(t,a)=>{const x=t/.45,k=S(x*Math.PI)*(1-x*.2);return{
    body:{rx:-16*a*k},head:{rx:-14*a*k},armL:{rz:-30*a*k},armR:{rz:30*a*k},root:{dz:-.12*a*k}}}},
  fall:{n:'쓰러짐',en:'Fall',len:1,once:true,hold:true,f:(t,a)=>{const x=ease(clamp(t/.8,0,1));return{
    root:{rx:-88*x*a},armL:{rz:-60*x*a},armR:{rz:60*x*a},head:{rx:-10*x*a}}}}
};
const PRESET_KEYS=Object.keys(PRESETS);
const PRESET_EN={};PRESET_KEYS.forEach(k=>PRESET_EN[PRESETS[k].en.toLowerCase()]=k);

/* ---------------- 내 모션 ---------------- */
const motions=()=>{const P=H.P&&H.P();if(!P)return[];if(!Array.isArray(P.motions))P.motions=[];return P.motions};
function normMotion(m){
  const o={id:String(m&&m.id||('mo_'+Math.random().toString(36).slice(2,9))),name:String(m&&m.name||'내 모션').slice(0,40),
    len:clamp(+(m&&m.len)||1,.1,30),loop:m?m.loop!==false:true,smooth:m?m.smooth!==false:true,tracks:{}};
  if(m&&m.hold)o.hold=true;
  const tr=m&&m.tracks&&typeof m.tracks==='object'?m.tracks:{};
  for(const k of Object.keys(tr)){if(!ROLE_SET.has(k)||!Array.isArray(tr[k]))continue;
    o.tracks[k]=tr[k].filter(q=>q&&isFinite(+q.t)).map(q=>{const r={t:clamp(+q.t,0,o.len)};CH.forEach(c=>{r[c]=+q[c]||0});return r}).sort((a,b)=>a.t-b.t)}
  return o;
}
function find(key){
  if(!key)return null;
  if(PRESETS[key])return{key,preset:PRESETS[key]};
  const lk=String(key).toLowerCase();if(PRESET_EN[lk])return{key:PRESET_EN[lk],preset:PRESETS[PRESET_EN[lk]]};
  const pk=PRESET_KEYS.find(k=>PRESETS[k].n===key);if(pk)return{key:pk,preset:PRESETS[pk]};
  const M=motions(),c=M.find(x=>x.id===key)||M.find(x=>x.name===key)||M.find(x=>x.name.toLowerCase()===lk);
  return c?{key:c.id,custom:c}:null;
}
const nameOf=key=>{const f=find(key);return!f?'':f.preset?T(f.preset.n):f.custom.name};
function list(){return[...PRESET_KEYS.map(k=>({key:k,name:PRESETS[k].n,en:PRESETS[k].en,preset:true})),...motions().map(c=>({key:c.id,name:c.name,custom:true}))]}
const lenOf=f=>f?(f.preset?f.preset.len:f.custom.len):1;
const loopOf=f=>f?(f.preset?!f.preset.once:f.custom.loop):true;
const holdOf=f=>!!(f&&(f.preset?f.preset.hold:f.custom.hold));
/* 키 사이 값 (부드럽게 = ease in-out) */
function trackAt(keys,t,sm){
  const o={};if(!keys||!keys.length)return o;
  if(t<=keys[0].t){CH.forEach(c=>o[c]=keys[0][c]||0);return o}
  const L=keys[keys.length-1];if(t>=L.t){CH.forEach(c=>o[c]=L[c]||0);return o}
  for(let i=0;i<keys.length-1;i++){const a=keys[i],b=keys[i+1];if(t>=a.t&&t<=b.t){let r=(t-a.t)/Math.max(1e-6,b.t-a.t);if(sm)r=ease(r);CH.forEach(c=>o[c]=(a[c]||0)+((b[c]||0)-(a[c]||0))*r);return o}}
  return o;
}
/* 모션 하나의 자세 (t초) */
function evalPose(f,t,amount){
  if(!f)return{};const a=amount==null?1:amount;
  if(f.preset){const r=f.preset.f(t,a)||{};return r}
  const c=f.custom,o={};
  for(const k of Object.keys(c.tracks)){const v=trackAt(c.tracks[k],t,c.smooth);if(a!==1)CH.forEach(ch=>v[ch]=(v[ch]||0)*a);o[k]=v}
  return o;
}
function mixPose(A,B,w){
  const o={},keys=new Set([...Object.keys(A||{}),...Object.keys(B||{})]);
  keys.forEach(k=>{const a=A&&A[k]||{},b=B&&B[k]||{},r={};CH.forEach(c=>{const v=(a[c]||0)*(1-w)+(b[c]||0)*w;if(v)r[c]=v});o[k]=r});
  return o;
}
/* 프리셋 → 내 모션 (키를 찍어서 고칠 수 있게) */
function fromPreset(key,name){
  const pr=PRESETS[key];if(!pr)return null;
  const n=pr.once?Math.max(6,Math.round(pr.len*10)):8,tracks={};
  for(let i=0;i<=n;i++){const t=+(pr.len*i/n).toFixed(3),q=pr.f(i===n&&!pr.once?0:t,1);
    for(const k of Object.keys(q)){if(!tracks[k])tracks[k]=[];const r={t};CH.forEach(c=>r[c]=+(+(q[k][c]||0)).toFixed(3));tracks[k].push(r)}}
  /* 회전 프리셋은 0→360을 마지막 키 직전까지만 (반복할 때 360=0) */
  if(key==='spin'&&tracks.root){const L=tracks.root[tracks.root.length-1];L.ry=360}
  return normMotion({name:name||T(pr.n)+' '+T('복사본'),len:pr.len,loop:!pr.once,hold:!!pr.hold,smooth:true,tracks});
}

/* ---------------- 행렬 (열 우선 4×4 · render3d.js와 같음) ---------------- */
function m4(){const a=new Float32Array(16);a[0]=a[5]=a[10]=a[15]=1;return a}
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s}return o}
function rot3(rx,ry,rz){const x=rx*D2R,y=ry*D2R,z=rz*D2R,cx=C(x),sx=S(x),cy=C(y),sy=S(y),cz=C(z),sz=S(z);
  const Ry=[cy,0,sy,0,1,0,-sy,0,cy],Rx=[1,0,0,0,cx,-sx,0,sx,cx],Rz=[cz,-sz,0,sz,cz,0,0,0,1];return m3mul(m3mul(Ry,Rx),Rz)}
function m3mul(a,b){const o=new Array(9);for(let r=0;r<3;r++)for(let c=0;c<3;c++)o[r*3+c]=a[r*3]*b[c]+a[r*3+1]*b[3+c]+a[r*3+2]*b[6+c];return o}
const m3T=a=>[a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]];
const m3v=(R,v)=>[R[0]*v[0]+R[1]*v[1]+R[2]*v[2],R[3]*v[0]+R[4]*v[1]+R[5]*v[2],R[6]*v[0]+R[7]*v[1]+R[8]*v[2]];
function fromR(R,t){const o=m4();for(let c=0;c<3;c++){o[c*4]=R[c];o[c*4+1]=R[3+c];o[c*4+2]=R[6+c]}o[12]=t[0];o[13]=t[1];o[14]=t[2];return o}
/* 메시 모양의 위아래 반 높이 (유니티 기본 도형 · 캡슐/원기둥 높이 2) */
const HALF={cube:.5,sphere:.5,capsule:1,cylinder:1,plane:0,quad:.5};
const pos3=o=>[+o.x||0,+o.y||0,+o.z||0];
const rotOf=o=>{const q=o.props||{};return rot3(+q.rx||0,+q.ry||0,+q.rot||0)};
/* 관절 위치: 팔 · 다리 · 꼬리 · 든 것 = 위 끝 / 머리 · 몸통 = 아래 끝 / 루트 = 제자리 */
function pivotOf(o,role){
  const p=pos3(o);if(role==='root')return p;
  const q=o.props||{},sh=q.mesh&&HALF[q.mesh.shape]!=null?HALF[q.mesh.shape]:.5,h=sh*(+q.sy||1);
  const mode=q.mpiv||(role==='head'||role==='body'?'bottom':'top');if(mode==='center')return p;
  const up=m3v(rotOf(o),[0,1,0]),s=mode==='bottom'?-h:h;return[p[0]+up[0]*s,p[1]+up[1]*s,p[2]+up[2]*s];
}
/* 부위 하나의 움직임 행렬 (모델 축 Rm 기준 회전 · 관절 피벗) */
function partMat(v,piv,Rm){
  if(!v)return null;let any=false;for(const c of CH)if(v[c]){any=true;break}if(!any)return null;
  const Rl=rot3(v.rx||0,v.ry||0,v.rz||0),Rw=m3mul(m3mul(Rm,Rl),m3T(Rm)),d=m3v(Rm,[v.dx||0,v.dy||0,v.dz||0]);
  const rp=m3v(Rw,piv);return fromR(Rw,[piv[0]-rp[0]+d[0],piv[1]-rp[1]+d[1],piv[2]-rp[2]+d[2]]);
}

/* ---------------- 실행 상태 ----------------
   st = {key, t, prev:{key,t}|null, fw(섞기 0~1), fd(섞는 시간), back(한 번짜리가 끝나면 돌아갈 모션), on} */
const edSt=new Map();let previewIds=new Set(),pvRaf=0,pvLast=0,WIN=null;
function stOf(store,o,make){let s=store.get(o.id);const mo=o.props.motion3;
  if(!s&&make){s={key:mo&&mo.clip||'idle',t:0,prev:null,fw:1,fd:.2,back:null,on:!!(mo&&mo.auto!==false)};store.set(o.id,s)}return s}
function play_(s,key,fade,restart){
  const f=find(key);if(!f)return false;
  if(s.key===f.key&&s.on&&!restart)return true;
  const was=find(s.key);
  /* 한 번짜리 모션(점프 · 공격 …)이 아직 재생 중이면 반복 모션(대기 · 걷기)은 끊지 않고 끝난 뒤로 미룸 — 매 프레임 Play("Idle")을 불러도 점프가 끝까지 나오게 */
  if(!restart&&s.on&&was&&!loopOf(was)&&!holdOf(was)&&loopOf(f)&&s.t<lenOf(was)){s.back=f.key;return true}
  if(!loopOf(f)&&was&&loopOf(was))s.back=was.key;else if(loopOf(f))s.back=null;
  s.prev=s.on&&was?{key:s.key,t:s.t}:null;s.fw=s.prev&&fade>0?0:1;s.fd=fade>0?fade:.0001;
  s.key=f.key;s.t=0;s.on=true;return true;
}
function stepSt(s,dt,mo){
  const sp=mo&&mo.speed!=null?+mo.speed:1;
  if(!s.on)return;
  s.t+=dt*sp;if(s.prev)s.prev.t+=dt*sp;
  if(s.fw<1){s.fw=Math.min(1,s.fw+dt/Math.max(.0001,s.fd));if(s.fw>=1)s.prev=null}
  const f=find(s.key);if(!f){s.on=false;return}
  const L=lenOf(f);
  if(!loopOf(f)&&s.t>=L){
    if(holdOf(f)){s.t=L;return}
    if(s.back){const b=s.back;s.back=null;play_(s,b,.15,true)}else{s.t=L;s.on=false;s.done=true}
  }
}
function poseOf(s,mo){
  const a=mo&&mo.amount!=null?+mo.amount:1;if(!s)return null;
  const f=find(s.key);if(!f)return null;
  const tt=t=>loopOf(f)?((t%lenOf(f))+lenOf(f))%lenOf(f):clamp(t,0,lenOf(f));
  if(!s.on&&!s.done)return null;
  let P=evalPose(f,tt(s.t),a);
  if(s.prev&&s.fw<1){const pf=find(s.prev.key);if(pf){const pt=loopOf(pf)?((s.prev.t%lenOf(pf))+lenOf(pf))%lenOf(pf):clamp(s.prev.t,0,lenOf(pf));P=mixPose(evalPose(pf,pt,a),P,ease(s.fw))}}
  return P;
}
/* 플레이: 매 프레임 (애니메이터 다음) */
function tick(p,dt){
  if(!p||!p.m)return;if(!p.mo)p.mo=new Map();
  for(const o of p.m.objs){const mo=o.props&&o.props.motion3;if(!mo||mo.on===false)continue;if(H.objOn&&!H.objOn(p.m,o))continue;
    const s=stOf(p.mo,o,true);stepSt(s,dt,mo)}
}
function reset(p){if(p)p.mo=new Map()}
/* ---------------- 그리기: 오브젝트 id → 움직임 행렬 ---------------- */
function kidsOf(m){const k=new Map();for(const o of m.objs){if(!o.parent)continue;if(!k.has(o.parent))k.set(o.parent,[]);k.get(o.parent).push(o)}return k}
function matrices(m,p){
  const out=new Map();if(!m||!m.objs)return out;
  const owners=m.objs.filter(o=>o.props&&o.props.motion3&&o.props.motion3.on!==false);if(!owners.length)return out;
  const kids=kidsOf(m),win=WIN&&WIN.obj;
  for(const o of owners){
    let pose=null;
    if(p&&p.m===m){const s=p.mo&&p.mo.get(o.id);pose=s?poseOf(s,o.props.motion3):null}
    else if(win===o.id&&WIN.scrub!=null&&WIN.f){pose=evalPose(WIN.f,WIN.scrub,o.props.motion3.amount!=null?+o.props.motion3.amount:1)}
    else if(previewIds.has(o.id)){const s=edSt.get(o.id);pose=s?poseOf(s,o.props.motion3):null}
    if(!pose)continue;
    applyModel(m,o,pose,kids,out);
  }
  return out;
}
function applyModel(m,root,pose,kids,out){
  const Rm=rotOf(root);
  /* 몸통 부위가 없으면 몸통 움직임을 루트에 (캡슐 하나짜리 주인공도 숨쉬고 흔들리게) */
  const desc=[];(function walk(o){(kids.get(o.id)||[]).forEach(c=>{desc.push(c);walk(c)})})(root);
  const hasBody=desc.some(c=>partOf(c)==='body');
  const rootV=Object.assign({},pose.root||{});if(!hasBody&&pose.body)CH.forEach(c=>rootV[c]=(rootV[c]||0)+(pose.body[c]||0));
  const D0=partMat(rootV,pivotOf(root,'root'),Rm);
  if(D0)out.set(root.id,D0);
  (function walk(o,Dp){(kids.get(o.id)||[]).forEach(c=>{
    const role=partOf(c);let D=Dp;
    if(role&&role!=='root'&&pose[role]){const L=partMat(pose[role],pivotOf(c,role),Rm);if(L)D=D?mul(D,L):L}
    if(D)out.set(c.id,D);walk(c,D)})})(root,D0);
}
/* ---------------- 편집 중 미리보기 ---------------- */
function pvLoop(t){
  pvRaf=0;const dt=pvLast?Math.min(.05,(t-pvLast)/1000):0;pvLast=t;
  const m=H.cur&&H.cur();if(!m){return}
  let any=false;
  for(const id of previewIds){const o=m.objs.find(q=>q.id===id);if(!o||!o.props.motion3){previewIds.delete(id);continue}any=true;
    const s=stOf(edSt,o,true);if(!s.on)play_(s,o.props.motion3.clip||'idle',0,true);
    if(WIN&&WIN.obj===id&&WIN.playing){s.key=WIN.key;}
    stepSt(s,dt,o.props.motion3);if(!s.on&&!holdOf(find(s.key)))play_(s,o.props.motion3.clip||'idle',0,true)}
  if(WIN&&WIN.playing&&WIN.f){WIN.scrub=((WIN.scrub||0)+dt*(WIN.speed||1));const L=lenOf(WIN.f);if(WIN.scrub>L){WIN.scrub=loopOf(WIN.f)?WIN.scrub%L:L;if(!loopOf(WIN.f))WIN.playing=false}winDrawTL();winSyncSliders();any=true}
  if(H.need)H.need();
  if(any&&!(H.play&&H.play()))pvRaf=requestAnimationFrame(pvLoop);else pvLast=0;
}
function pvKick(){if(!pvRaf){pvLast=0;pvRaf=requestAnimationFrame(pvLoop)}}
function preview(o,on){if(!o)return;if(on){previewIds.add(o.id);const s=stOf(edSt,o,true);play_(s,o.props.motion3&&o.props.motion3.clip||'idle',0,true);pvKick()}else{previewIds.delete(o.id);edSt.delete(o.id);if(H.need)H.need()}}
const isPreview=o=>!!o&&previewIds.has(o.id);

/* ---------------- 스크립트: GetComponent<Motion3D>() ---------------- */
function proxy(m,o){
  const st=()=>{const p=H.play&&H.play();if(!p)throw new Error('Motion3D는 플레이 중에만 쓸 수 있습니다');if(!p.mo)p.mo=new Map();return stOf(p.mo,o,true)};
  const mo=()=>o.props.motion3;
  const fmt=v=>H.fmt?H.fmt(v):String(v);
  const warn=n=>{if(H.log)H.log('warn',`Motion3D: '${n}' 모션이 없습니다 (${o.name}) — 프리셋 이름(Idle · Walk · Run · Jump · Wave · Attack · Spin · Float · Dance · Nod · Hit · Fall · 대기 · 걷기 …)이나 모션 창에서 만든 이름을 쓰세요`)};
  return{__h:'Motion3D',__o:o,name:o.name,
    get(n){switch(n){
      case'clip':case'current':{const s=st(),f=find(s.key);return f?(f.preset?f.preset.en:f.custom.name):''}
      case'isPlaying':{const s=st();return!!s.on}
      case'time':return+st().t.toFixed(4);
      case'speed':return mo().speed==null?1:+mo().speed;
      case'amount':return mo().amount==null?1:+mo().amount;
      case'enabled':return mo().on!==false;
      case'gameObject':return H.goProxy?H.goProxy(m,o):null;case'transform':return H.trProxy?H.trProxy(m,o):null;
    }throw new Error('Motion3D.'+n+'은(는) 없습니다')},
    set(n,v){switch(n){
      case'speed':mo().speed=clamp(+v||0,0,10);return;
      case'amount':mo().amount=clamp(+v||0,0,5);return;
      case'enabled':if(v)delete mo().on;else mo().on=false;return;
    }throw new Error('Motion3D.'+n+'에 값을 넣을 수 없습니다')},
    call(n,a){
      if(n==='Play'||n==='CrossFade'){const k=fmt(a[0]);const fd=n==='CrossFade'?(a.length>1?+a[1]:.25):(mo().fade!=null?+mo().fade:.2);const s0=st(),was=s0.key,on0=s0.on;if(!play_(s0,k,fd,false))warn(k);else if(H.emit&&(was!==s0.key||!on0)){const f=find(k);H.emit('motion:play:'+(f.preset?f.key:f.custom.name))}return null}
      if(n==='Restart'){const s=st();play_(s,s.key,0,true);return null}
      if(n==='Stop'){const s=st();s.on=false;s.done=false;s.prev=null;return null}
      if(n==='Has'){return!!find(fmt(a[0]))}
      throw new Error('Motion3D.'+n+'()은(는) 없습니다')}};
}

/* ---------------- 사람형 3D 캐릭터 ---------------- */
/* add(name,x,y,z,props,parentId) → 오브젝트 (엔진이 만들어 줌) */
function humanoid(add,x,y,z,opt){
  opt=opt||{};const col=opt.color||'#4aa3ff',skin=opt.skin||'#ffd7b0',leg=opt.leg||'#33415c';
  const M=(shape,color)=>({shape,color,gloss:.25,shadow:true});
  const root=add(opt.name||T('3D 캐릭터'),x,y,z,{motion3:{clip:'idle',speed:1,amount:1,auto:true,fade:.2},col3:{trigger:false,auto:false,w:.8,h:1.9,d:.5,cx:0,cy:.95,cz:0}},null);
  const body=add(T('몸통'),x,y+1.05,z,{mesh:M('cube',col),sx:.62,sy:.72,sz:.36,part:'body'},root.id);
  add(T('머리'),x,y+1.68,z,{mesh:M('sphere',skin),sx:.48,sy:.48,sz:.48,part:'head'},body.id);
  add(T('왼팔'),x-.43,y+1.07,z,{mesh:M('cube',col),sx:.18,sy:.62,sz:.18,part:'armL'},body.id);
  add(T('오른팔'),x+.43,y+1.07,z,{mesh:M('cube',col),sx:.18,sy:.62,sz:.18,part:'armR'},body.id);
  add(T('왼다리'),x-.16,y+.36,z,{mesh:M('cube',leg),sx:.22,sy:.68,sz:.24,part:'legL'},root.id);
  add(T('오른다리'),x+.16,y+.36,z,{mesh:M('cube',leg),sx:.22,sy:.68,sz:.24,part:'legR'},root.id);
  return root;
}

/* ===================== 모션 창 ===================== */
const CSS=`
#m3win{position:fixed;z-index:9000;left:50%;bottom:14px;transform:translateX(-50%);width:min(760px,calc(100vw - 16px));max-height:calc(100vh - 28px);min-width:min(340px,calc(100vw - 16px));min-height:180px;resize:both;overflow:hidden;box-sizing:border-box;display:flex;flex-direction:column;background:color-mix(in srgb,var(--win,#0b0b0e) 94%,transparent);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);color:var(--fg,#eceef3);border:1px solid var(--line2,#30333d);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.45);font:13px/1.45 var(--f-ui,system-ui,sans-serif)}
#m3win .m3h{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid var(--line,#262833);cursor:move;user-select:none}
#m3win .m3h b{font-size:14px}#m3win .m3h small{color:var(--mute,#8b90a3)}#m3win .m3h .sp{flex:1}
#m3win .m3b{padding:10px 12px;overflow:auto;flex:1;min-height:0;display:flex;flex-direction:column;gap:9px}
#m3win .m3r{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#m3win .m3r>label{color:var(--mute,#8b90a3);min-width:62px}
#m3win select,#m3win input[type=text],#m3win input[type=number]{box-sizing:border-box;height:30px;min-height:30px;line-height:20px;background:var(--field,#0f1015);color:inherit;border:1px solid var(--line2,#30333d);border-radius:6px;padding:0 8px;font:inherit;margin:0}
#m3win select{flex:1 1 180px;min-width:0;max-width:100%}
#m3win .m3r{min-width:0}#m3win .m3r input[type=range]{flex:1 1 90px;min-width:70px}
#m3win button.m3b2{box-sizing:border-box;min-height:30px;white-space:nowrap}
#m3win input[type=number]{width:64px}
#m3win button.m3b2{background:var(--btn,#22252f);color:inherit;border:1px solid var(--line2,#30333d);border-radius:7px;padding:4px 10px;font:inherit;cursor:pointer}
#m3win button.m3b2:hover{border-color:var(--accent,#e9bd0c)}#m3win button.pri{background:var(--accent,#e9bd0c);color:#1a1400;border-color:transparent;font-weight:600}
#m3win button.m3b2[disabled]{opacity:.45;cursor:default}
#m3win .m3parts{display:flex;gap:5px;flex-wrap:wrap}
#m3win .m3parts button{background:var(--field,#0f1015);color:var(--mute,#8b90a3);border:1px solid var(--line2,#30333d);border-radius:999px;padding:3px 10px;font:inherit;cursor:pointer}
#m3win .m3parts button.has{color:var(--fg,#eceef3)}#m3win .m3parts button.on{background:var(--accent,#e9bd0c);color:#1a1400;border-color:transparent}
#m3win .m3parts button i{font-style:normal;opacity:.65;font-size:11px;margin-left:3px}
#m3win canvas{width:100%;height:clamp(110px,24vh,190px);flex-shrink:0;display:block;border-radius:8px;background:var(--field,#0f1015);cursor:pointer;touch-action:none}
#m3win .m3sl{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 14px}
#m3win .m3sl label{display:flex;align-items:center;gap:6px;color:var(--mute,#8b90a3)}#m3win .m3sl input[type=range]{flex:1;min-width:0}
#m3win .m3sl output{width:44px;text-align:right;color:var(--fg,#eceef3);font-family:var(--f-mono,monospace);font-size:12px}
#m3win .m3hint{color:var(--mute,#8b90a3);font-size:12px}
#m3win .m3sec{border-top:1px solid var(--line,#262833);padding-top:9px}
@media (max-width:620px){#m3win .m3sl{grid-template-columns:1fr}}`;
function winCss(){if(document.getElementById('m3css'))return;const s=document.createElement('style');s.id='m3css';s.textContent=CSS;document.head.append(s)}
function winObj(){const m=H.cur&&H.cur();return m&&WIN?m.objs.find(o=>o.id===WIN.obj)||null:null}
function modelParts(o){const m=H.cur();const kids=kidsOf(m),have=new Set(['root']);(function walk(x){(kids.get(x.id)||[]).forEach(c=>{const r=partOf(c);if(r)have.add(r);walk(c)})})(o);return have}
function openWindow(o){
  if(!o||!o.props||!o.props.motion3){if(H.toast)H.toast(T('3D 모션 컴포넌트가 있는 오브젝트를 고르세요'));return}
  winCss();closeWindow(true);
  const mo=o.props.motion3;
  WIN={obj:o.id,key:mo.clip||'idle',f:find(mo.clip||'idle'),scrub:0,playing:true,part:'armR',selKey:null,speed:1};
  const el=document.createElement('div');el.id='m3win';el.setAttribute('role','dialog');document.body.append(el);WIN.el=el;
  winRender();previewIds.add(o.id);pvKick();
  try{WIN.ro=new ResizeObserver(()=>winDrawTL());WIN.ro.observe(el)}catch(e){}
  /* 끌어서 옮기기 */
  el.addEventListener('pointerdown',e=>{const h=e.target.closest('.m3h');if(!h||e.target.closest('button'))return;const r=el.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top;el.style.transform='none';
    const mv=ev=>{el.style.left=clamp(ev.clientX-sx,0,Math.max(0,innerWidth-80))+'px';el.style.top=clamp(ev.clientY-sy,0,innerHeight-40)+'px';el.style.bottom='auto'};const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up)};addEventListener('pointermove',mv);addEventListener('pointerup',up)});
}
function closeWindow(silent){if(!WIN)return;const id=WIN.obj;try{WIN.ro&&WIN.ro.disconnect()}catch(e){}try{WIN.el.remove()}catch(e){}WIN=null;if(!silent){previewIds.delete(id);edSt.delete(id)}if(H.need)H.need();if(!silent&&H.renderInsp)H.renderInsp()}
const fx=v=>(Math.round(v*100)/100).toString();
function winRender(){
  const o=winObj();if(!o){closeWindow();return}
  const f=WIN.f=find(WIN.key),cust=f&&f.custom,L=lenOf(f),have=modelParts(o),mo=o.props.motion3;
  const opts=list().map(c=>`<option value="${esc(c.key)}"${c.key===WIN.key?' selected':''}>${esc(c.preset?T(c.name)+' ('+c.en+')':c.name)}${c.custom?' ★':''}</option>`).join('');
  const using=mo.clip===WIN.key;
  let h=`<div class="m3h"><b>${esc(T('모션'))}</b><small>Motion3D · ${esc(o.name)}</small><span class="sp"></span><button class="m3b2" data-m3="close" title="${esc(T('닫기'))}">✕</button></div><div class="m3b">
  <div class="m3r"><label>${esc(T('모션'))}</label><select data-m3s="key">${opts}</select>
    <button class="m3b2" data-m3="play">${WIN.playing?'⏸':'▶'}</button>
    <button class="m3b2${using?'':' pri'}" data-m3="use"${using?' disabled':''}>${esc(using?T('지금 쓰는 모션'):T('이 모션 쓰기'))}</button>
    ${f&&f.preset?`<button class="m3b2" data-m3="copy" title="${esc(T('프리셋을 내 모션으로 복사해 키를 고칠 수 있게 한다'))}">${esc(T('복사해서 고치기'))}</button>`:''}
    <button class="m3b2" data-m3="new">${esc(T('＋ 새 모션'))}</button></div>
  <div class="m3r"><label>${esc(T('빠르기'))}</label><input type="range" min="0.1" max="3" step="0.05" value="${mo.speed==null?1:mo.speed}" data-m3s="speed"><output>${fx(mo.speed==null?1:+mo.speed)}×</output>
    <label style="min-width:auto;margin-left:10px">${esc(T('세기'))}</label><input type="range" min="0" max="2" step="0.05" value="${mo.amount==null?1:mo.amount}" data-m3s="amount"><output>${fx(mo.amount==null?1:+mo.amount)}×</output></div>`;
  if(cust){
    const tr=cust.tracks[WIN.part]||[],cur=trackAt(tr,WIN.scrub,cust.smooth),onKey=tr.find(q=>Math.abs(q.t-WIN.scrub)<1e-3);
    h+=`<div class="m3sec m3r"><label>${esc(T('이름'))}</label><input type="text" maxlength="40" value="${esc(cust.name)}" data-m3s="name" style="width:150px">
      <label style="min-width:auto">${esc(T('길이(초)'))}</label><input type="number" min="0.1" max="30" step="0.05" value="${cust.len}" data-m3s="len">
      <label style="min-width:auto"><input type="checkbox" data-m3s="loop"${cust.loop?' checked':''}> ${esc(T('반복'))}</label>
      <label style="min-width:auto"><input type="checkbox" data-m3s="smooth"${cust.smooth?' checked':''}> ${esc(T('부드럽게'))}</label>
      <span class="sp" style="flex:1"></span><button class="m3b2" data-m3="del">${esc(T('모션 삭제'))}</button></div>
    <div class="m3parts">${ROLES.map(r=>{const n=(cust.tracks[r[0]]||[]).length;return`<button data-m3p="${r[0]}" class="${r[0]===WIN.part?'on ':''}${have.has(r[0])?'has':''}" title="${esc(have.has(r[0])?'':T('이 모델에는 이 부위가 없다 (자식 오브젝트의 「모션 부위」로 정할 수 있다)'))}">${esc(T(r[1]))}${n?`<i>${n}</i>`:''}</button>`}).join('')}</div>
    <canvas id="m3tl"></canvas>
    <div class="m3r"><span class="m3hint">${esc(T('시간'))} <b id="m3time">${fx(WIN.scrub)}</b>s / ${fx(L)}s · ${esc(T(ROLE_N(WIN.part)))} ${onKey?'◆ '+esc(T('키 위')):''}</span><span style="flex:1"></span>
      <button class="m3b2" data-m3="prev">◀ ${esc(T('이전 키'))}</button><button class="m3b2" data-m3="next">${esc(T('다음 키'))} ▶</button>
      <button class="m3b2 pri" data-m3="key">◆ ${esc(T('키 추가'))}</button><button class="m3b2" data-m3="delkey"${onKey?'':' disabled'}>${esc(T('키 삭제'))}</button>
      <button class="m3b2" data-m3="mirror" title="${esc(T('왼쪽 부위의 키를 오른쪽에(또는 반대로) 좌우 대칭으로 복사한다'))}">${esc(T('좌우 대칭 복사'))}</button></div>
    <div class="m3sl">${[['rx','회전 X (앞뒤)',-180,180,1],['ry','회전 Y (좌우 돌기)',-180,180,1],['rz','회전 Z (옆으로)',-180,180,1],['dx','이동 X',-2,2,.01],['dy','이동 Y',-2,2,.01],['dz','이동 Z',-2,2,.01]].map(([c,n,a,b,st])=>
      `<label>${esc(T(n))}<input type="range" min="${a}" max="${b}" step="${st}" value="${+(cur[c]||0).toFixed(3)}" data-m3c="${c}"><output>${fx(cur[c]||0)}</output></label>`).join('')}</div>
    <p class="m3hint">${esc(T('타임라인을 눌러 시간을 고르고, 부위를 고른 뒤 슬라이더를 움직이면 그 시간에 키가 생긴다(자동 키). 키(◆)를 끌어 시간을 옮길 수 있다. 플레이 중 스크립트에서 GetComponent<Motion3D>().Play("이름")으로 튼다.'))}</p>`;
  }else{
    h+=`<div class="m3sec"><canvas id="m3tl"></canvas><p class="m3hint">${esc(T('프리셋 모션은 그대로 쓰거나 「복사해서 고치기」로 내 모션을 만들어 키를 고칠 수 있다. 빠르기 · 세기는 이 오브젝트의 컴포넌트 값이다.'))}</p></div>`;
  }
  h+='</div>';
  WIN.el.innerHTML=h;
  winBind();winDrawTL();
}
function winCommit(){if(H.commit)H.commit();else if(H.markDirty)H.markDirty()}
function winBind(){
  const el=WIN.el;
  el.onclick=e=>{
    const b=e.target.closest('[data-m3],[data-m3p]');if(!b||b.disabled)return;const o=winObj();if(!o)return;
    if(b.dataset.m3p){WIN.part=b.dataset.m3p;winRender();return}
    const a=b.dataset.m3,f=WIN.f,cust=f&&f.custom;
    if(a==='close'){closeWindow();return}
    if(a==='play'){WIN.playing=!WIN.playing;if(WIN.playing&&!loopOf(f)&&WIN.scrub>=lenOf(f))WIN.scrub=0;pvKick();winRender();return}
    if(a==='use'){o.props.motion3.clip=WIN.key;winCommit();const s=edSt.get(o.id);if(s)play_(s,WIN.key,.2,true);if(H.renderInsp)H.renderInsp();winRender();return}
    if(a==='copy'){const c=fromPreset(WIN.key);c.name=uniqName(c.name);motions().push(c);WIN.key=c.id;WIN.scrub=0;WIN.playing=false;o.props.motion3.clip=c.id;winCommit();if(H.renderInsp)H.renderInsp();winRender();if(H.toast)H.toast(T('「{n}」을(를) 만들었다 · 부위를 고르고 키를 고쳐 보자',{n:c.name}));return}
    if(a==='new'){const c=normMotion({name:uniqName(T('내 모션')),len:1,loop:true,tracks:{}});motions().push(c);WIN.key=c.id;WIN.scrub=0;WIN.playing=false;winCommit();winRender();return}
    if(!cust)return;
    if(a==='del'){if(!confirm(T('「{n}」 모션을 지울까요?',{n:cust.name})))return;const M=motions(),i=M.indexOf(cust);if(i>=0)M.splice(i,1);
      const m=H.cur();(m?m.objs:[]).forEach(q=>{if(q.props.motion3&&q.props.motion3.clip===cust.id)q.props.motion3.clip='idle'});WIN.key='idle';winCommit();if(H.renderInsp)H.renderInsp();winRender();return}
    if(a==='key'){setKey(cust,WIN.part,WIN.scrub,trackAt(cust.tracks[WIN.part]||[],WIN.scrub,cust.smooth));winCommit();winRender();return}
    if(a==='delkey'){const tr=cust.tracks[WIN.part]||[];const i=tr.findIndex(q=>Math.abs(q.t-WIN.scrub)<1e-3);if(i>=0){tr.splice(i,1);if(!tr.length)delete cust.tracks[WIN.part]}winCommit();winRender();return}
    if(a==='prev'||a==='next'){const ts=[...new Set(Object.values(cust.tracks).flat().map(q=>q.t))].sort((x,y)=>x-y);
      const t=a==='prev'?[...ts].reverse().find(x=>x<WIN.scrub-1e-3):ts.find(x=>x>WIN.scrub+1e-3);if(t!=null){WIN.scrub=t;WIN.playing=false;winRender()}return}
    if(a==='mirror'){const pairs=[['armL','armR'],['legL','legR']];let n=0;
      const src=WIN.part.endsWith('L')?'L':WIN.part.endsWith('R')?'R':null;
      pairs.forEach(([l,r])=>{const from=src==='R'?r:l,to=src==='R'?l:r;if(src&&!WIN.part.startsWith(from.slice(0,-1)))return;const tr=cust.tracks[from];if(!tr)return;cust.tracks[to]=tr.map(q=>({t:q.t,dx:-q.dx,dy:q.dy,dz:q.dz,rx:q.rx,ry:-q.ry,rz:-q.rz}));n++});
      if(!n&&H.toast)H.toast(T('왼팔 · 오른팔 · 왼다리 · 오른다리 중 하나를 고르고 누르세요'));winCommit();winRender();return}
  };
  el.oninput=e=>{
    const t=e.target,o=winObj();if(!o)return;const f=WIN.f,cust=f&&f.custom;
    if(t.dataset.m3s==='speed'||t.dataset.m3s==='amount'){const v=+t.value;o.props.motion3[t.dataset.m3s]=v;const out=t.nextElementSibling;if(out)out.textContent=fx(v)+'×';if(H.markDirty)H.markDirty();return}
    if(t.dataset.m3c&&cust){const v=+t.value,c=t.dataset.m3c;const cur=trackAt(cust.tracks[WIN.part]||[],WIN.scrub,cust.smooth);cur[c]=v;setKey(cust,WIN.part,WIN.scrub,cur);WIN.playing=false;const out=t.nextElementSibling;if(out)out.textContent=fx(v);winDrawTL();if(H.need)H.need();return}
  };
  el.onchange=e=>{
    const t=e.target,o=winObj();if(!o)return;const f=WIN.f,cust=f&&f.custom;
    if(t.dataset.m3s==='key'){WIN.key=t.value;WIN.scrub=0;WIN.playing=true;pvKick();winRender();return}
    if(t.dataset.m3s==='speed'||t.dataset.m3s==='amount'){winCommit();if(H.renderInsp)H.renderInsp();return}
    if(t.dataset.m3c){winCommit();winRender();return}
    if(!cust)return;
    if(t.dataset.m3s==='name'){const v=t.value.trim().slice(0,40);if(v){cust.name=v;winCommit();if(H.renderInsp)H.renderInsp();winRender()}return}
    if(t.dataset.m3s==='len'){const v=clamp(+t.value||1,.1,30);const k=v/cust.len;Object.values(cust.tracks).forEach(tr=>tr.forEach(q=>q.t=+(q.t*k).toFixed(3)));cust.len=v;WIN.scrub=Math.min(WIN.scrub,v);winCommit();winRender();return}
    if(t.dataset.m3s==='loop'){cust.loop=t.checked;winCommit();winRender();return}
    if(t.dataset.m3s==='smooth'){cust.smooth=t.checked;winCommit();winRender();return}
  };
  const cv=el.querySelector('#m3tl');if(!cv)return;
  cv.onpointerdown=e=>{
    const f=WIN.f,cust=f&&f.custom,L=lenOf(f),r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,W=r.width;
    const tAt=px=>clamp((px-TLX)/(W-TLX-12)*L,0,L);
    /* 키 잡기 (그 부위의 줄) */
    let drag=null;
    if(cust){const rows=ROLES.map(q=>q[0]).filter(k=>cust.tracks[k]&&cust.tracks[k].length||k===WIN.part),rh=Math.min(18,(r.height-22)/Math.max(1,rows.length));
      const ri=Math.floor((y-18)/rh),role=rows[ri];
      if(role){const k=(cust.tracks[role]||[]).find(q=>Math.abs(TLX+q.t/L*(W-TLX-12)-x)<7);if(k){drag=k;WIN.part=role}}}
    WIN.playing=false;WIN.scrub=+tAt(x).toFixed(3);
    const snap=t=>{const st=1/30;return Math.round(t/st)*st};
    if(drag)WIN.scrub=drag.t;
    winDrawTL();winSyncSliders();if(H.need)H.need();
    cv.setPointerCapture(e.pointerId);
    cv.onpointermove=ev=>{const t=+snap(tAt(ev.clientX-r.left)).toFixed(3);if(drag){drag.t=t;WIN.scrub=t}else WIN.scrub=+tAt(ev.clientX-r.left).toFixed(3);winDrawTL();winSyncSliders();if(H.need)H.need()};
    cv.onpointerup=()=>{cv.onpointermove=null;cv.onpointerup=null;if(drag){const tr=cust.tracks[WIN.part];tr.sort((a,b)=>a.t-b.t);winCommit()}winRender()};
  };
}
function uniqName(b){const has=new Set(motions().map(c=>c.name));if(!has.has(b))return b;for(let i=2;i<99;i++)if(!has.has(b+' '+i))return b+' '+i;return b+' '+Date.now()}
function setKey(c,role,t,v){
  if(!c.tracks[role])c.tracks[role]=[];const tr=c.tracks[role];t=+(+t).toFixed(3);
  let k=tr.find(q=>Math.abs(q.t-t)<1e-3);if(!k){k={t};tr.push(k);tr.sort((a,b)=>a.t-b.t)}
  CH.forEach(ch=>k[ch]=+(+(v[ch]||0)).toFixed(3));
}
function winSyncSliders(){
  if(!WIN||!WIN.el)return;const f=WIN.f,cust=f&&f.custom;const tm=WIN.el.querySelector('#m3time');if(tm)tm.textContent=fx(WIN.scrub||0);
  if(!cust)return;const cur=trackAt(cust.tracks[WIN.part]||[],WIN.scrub,cust.smooth);
  WIN.el.querySelectorAll('[data-m3c]').forEach(i=>{const v=+(cur[i.dataset.m3c]||0);i.value=v;const out=i.nextElementSibling;if(out)out.textContent=fx(v)});
}
const TLX=74;
function winDrawTL(){
  if(!WIN||!WIN.el)return;const cv=WIN.el.querySelector('#m3tl');if(!cv)return;
  const r=cv.getBoundingClientRect(),d=devicePixelRatio||1;if(!r.width)return;cv.width=Math.round(r.width*d);cv.height=Math.round(r.height*d);
  const g=cv.getContext('2d');g.setTransform(d,0,0,d,0,0);const W=r.width,Hh=r.height,f=WIN.f,L=lenOf(f),cust=f&&f.custom;
  const light=document.documentElement.dataset.theme==='light';
  g.fillStyle=light?'#eceef3':'#0f1015';g.fillRect(0,0,W,Hh);
  const X=t=>TLX+t/L*(W-TLX-12);
  /* 눈금 */
  g.font='10px system-ui';g.fillStyle=light?'#6b6b78':'#8b90a3';g.strokeStyle=light?'rgba(0,0,0,.08)':'rgba(255,255,255,.07)';
  const step=L>4?1:L>1.5?.5:L>.6?.1:.05;
  for(let t=0;t<=L+1e-6;t+=step){const x=X(t);g.beginPath();g.moveTo(x,14);g.lineTo(x,Hh);g.stroke();const lb=fx(t),lw=g.measureText(lb).width;g.fillText(lb,x+2+lw>W-2?x-lw-2:x+2,10)}
  if(cust){
    const rows=ROLES.map(q=>q[0]).filter(k=>cust.tracks[k]&&cust.tracks[k].length||k===WIN.part),rh=Math.min(18,(Hh-22)/Math.max(1,rows.length));
    rows.forEach((k,i)=>{const y=18+i*rh;if(k===WIN.part){g.fillStyle=light?'rgba(233,189,12,.18)':'rgba(233,189,12,.12)';g.fillRect(0,y,W,rh)}
      g.fillStyle=light?'#59607a':'#8b90a3';g.fillText(T(ROLE_N(k)),6,y+rh/2+3);
      (cust.tracks[k]||[]).forEach(q=>{const x=X(q.t),cy=y+rh/2;g.fillStyle=Math.abs(q.t-WIN.scrub)<1e-3&&k===WIN.part?'#ffd34d':'#e9bd0c';g.beginPath();g.moveTo(x,cy-5);g.lineTo(x+5,cy);g.lineTo(x,cy+5);g.lineTo(x-5,cy);g.closePath();g.fill()})});
  }else{
    /* 프리셋: 부위별 움직임 곡선 (회전 X) */
    const parts=['legL','legR','armL','armR','root','body','head'],cols=['#4cc9f0','#4895ef','#f72585','#b5179e','#e9bd0c','#06d6a0','#ff8a5c'];
    parts.forEach((p,i)=>{g.strokeStyle=cols[i];g.lineWidth=1.5;g.beginPath();let any=false;
      for(let k=0;k<=80;k++){const t=L*k/80,q=f.preset.f(t,1)[p];if(!q)continue;const v=(q.rx||0)+(q.rz||0)+(q.ry||0)*.3+(q.dy||0)*200;any=true;const x=X(t),y=Hh/2+14-clamp(v,-180,180)/180*(Hh/2-18);if(k)g.lineTo(x,y);else g.moveTo(x,y)}
      if(any)g.stroke()});g.lineWidth=1;
  }
  const x=X(clamp(WIN.scrub||0,0,L));g.strokeStyle='#ff5d5d';g.beginPath();g.moveTo(x,0);g.lineTo(x,Hh);g.stroke();
}
/* 엔진 연결 */
function use(h){H=Object.assign(H,h||{})}
if(window.TI18N)TI18N.add({
 '전체 (루트)':['Whole (root)','全体（ルート）','整体（根）'],'몸통':['Body','胴体','躯干'],'머리':['Head','頭','头'],'왼팔':['Left arm','左腕','左臂'],'오른팔':['Right arm','右腕','右臂'],'왼다리':['Left leg','左脚','左腿'],'오른다리':['Right leg','右脚','右腿'],'꼬리':['Tail','しっぽ','尾巴'],'손에 든 것':['Held item','手に持つ物','手持物品'],
 '대기':['Idle','待機','待机'],'걷기':['Walk','歩く','行走'],'달리기':['Run','走る','奔跑'],'점프':['Jump','ジャンプ','跳跃'],'손 흔들기':['Wave','手を振る','挥手'],'공격':['Attack','攻撃','攻击'],'회전':['Spin','回転','旋转'],'둥실':['Float','ふわふわ','漂浮'],'춤':['Dance','ダンス','跳舞'],'끄덕이기':['Nod','うなずく','点头'],'맞음':['Hit','被弾','受击'],'쓰러짐':['Fall','倒れる','倒下'],
 '모션':['Motion','モーション','动作'],'이 모션 쓰기':['Use this motion','このモーションを使う','使用此动作'],'지금 쓰는 모션':['Current motion','使用中のモーション','当前动作'],'복사해서 고치기':['Copy & edit','コピーして編集','复制并编辑'],'＋ 새 모션':['＋ New motion','＋ 新しいモーション','＋ 新动作'],
 '빠르기':['Speed','速さ','速度'],'세기':['Strength','強さ','幅度'],'이름':['Name','名前','名称'],'길이(초)':['Length (s)','長さ（秒）','长度（秒）'],'반복':['Loop','ループ','循环'],'부드럽게':['Smooth','なめらか','平滑'],'모션 삭제':['Delete motion','モーション削除','删除动作'],
 '시간':['Time','時間','时间'],'이전 키':['Prev key','前のキー','上一关键帧'],'다음 키':['Next key','次のキー','下一关键帧'],'키 추가':['Add key','キー追加','添加关键帧'],'키 삭제':['Delete key','キー削除','删除关键帧'],'좌우 대칭 복사':['Mirror L↔R','左右対称コピー','左右镜像复制'],'키 위':['on key','キー上','在关键帧上'],
 '회전 X (앞뒤)':['Rotate X (fwd/back)','回転 X（前後）','旋转 X（前后）'],'회전 Y (좌우 돌기)':['Rotate Y (turn)','回転 Y（左右）','旋转 Y（转身）'],'회전 Z (옆으로)':['Rotate Z (sideways)','回転 Z（横）','旋转 Z（侧向）'],'이동 X':['Move X','移動 X','移动 X'],'이동 Y':['Move Y','移動 Y','移动 Y'],'이동 Z':['Move Z','移動 Z','移动 Z'],
 '내 모션':['My motion','マイモーション','我的动作'],'복사본':['copy','コピー','副本'],'3D 캐릭터':['3D Character','3D キャラクター','3D 角色'],'닫기':['Close','閉じる','关闭'],
 '3D 모션 컴포넌트가 있는 오브젝트를 고르세요':['Select an object with a 3D Motion component','3D モーションコンポーネントのあるオブジェクトを選んでください','请选择带有 3D 动作组件的对象'],
 '타임라인을 눌러 시간을 고르고, 부위를 고른 뒤 슬라이더를 움직이면 그 시간에 키가 생긴다(자동 키). 키(◆)를 끌어 시간을 옮길 수 있다. 플레이 중 스크립트에서 GetComponent<Motion3D>().Play("이름")으로 튼다.':['Click the timeline to pick a time, choose a body part and move a slider to set a key there (auto key). Drag a key (◆) to move it. In play mode, scripts play it with GetComponent<Motion3D>().Play("name").','タイムラインで時間を選び、部位を選んでスライダーを動かすとその時間にキーができます（自動キー）。キー（◆）はドラッグで移動。プレイ中はスクリプトから GetComponent<Motion3D>().Play("名前") で再生。','点击时间轴选择时间，选好部位后拖动滑块即在该时间生成关键帧（自动关键帧）。拖动关键帧（◆）可移动。运行时用 GetComponent<Motion3D>().Play("名称") 播放。'],
 '프리셋 모션은 그대로 쓰거나 「복사해서 고치기」로 내 모션을 만들어 키를 고칠 수 있다. 빠르기 · 세기는 이 오브젝트의 컴포넌트 값이다.':['Use a preset as is, or “Copy & edit” it into your own motion and change its keys. Speed and strength belong to this object’s component.','プリセットはそのまま使うか、「コピーして編集」でマイモーションにしてキーを直せます。速さ・強さはこのオブジェクトのコンポーネントの値です。','预设动作可直接使用，或“复制并编辑”成自己的动作再修改关键帧。速度和幅度是此对象组件的值。']
});
window.MOTION3D={use,ROLES,PRESETS,PRESET_KEYS,list,nameOf,find,partOf,guessPart,matrices,tick,reset,proxy,preview,isPreview,openWindow,closeWindow,humanoid,fromPreset,normMotion,evalPose,lenOf,loopOf,isOpen:()=>!!WIN,winObjId:()=>WIN&&WIN.obj};
})();

/* model3d.js — Thaniya Engine 3D 모델(glTF 2.0 · GLB) 읽기 · 자세 계산 · 그릴 목록 만들기
   · 에셋 스토어의 로우폴리 3D 모델(.glb)과 내 컴퓨터의 .glb / .gltf(파일 안에 데이터가 들어 있는 것)를 읽는다
   · 메시(삼각형) · 재질 색(baseColorFactor) · 텍스처(baseColorTexture) · 꼭짓점 색(COLOR_0)
   · 노드 계층(위치 · 회전 · 크기) · 애니메이션(이동 · 회전 · 크기, LINEAR · STEP · CUBICSPLINE) · 스킨(뼈대, CPU 스키닝)
   · 좌표: glTF는 오른손 좌표계(Y 위 · +Z 앞)라서 X를 뒤집어 엔진(유니티와 같은 왼손 좌표계)에 맞춘다
   사용:
     const md = await M3D.load(id, dataURL)        → 모델 (같은 id는 한 번만 읽음)
     M3D.get(id)                                   → 읽어 둔 모델 또는 null (아직 읽는 중이면 null, 읽기 시작함)
     M3D.items(md, objId, objMatrix, {anim, time}) → render3d 아이템 목록
     M3D.info(md)                                  → {tris, verts, mats, anims:[이름], dims:[x,y,z], bounds}
   window.M3D */
(function(){
'use strict';
const R3=()=>window.R3D;
const CT={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16};
const NORMDIV={5120:127,5121:255,5122:32767,5123:65535};

/* ---------------- 바이트 → glTF JSON + 바이너리 ---------------- */
function b64ToU8(b64){const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
function dataUrlBytes(src){const i=src.indexOf(',');if(i<0)throw new Error('data URL이 아닙니다');const head=src.slice(0,i);
  return /;base64$/i.test(head)?b64ToU8(src.slice(i+1)):new TextEncoder().encode(decodeURIComponent(src.slice(i+1)))}
function splitGLB(u8){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  if(dv.getUint32(0,true)!==0x46546C67){ /* glTF JSON (.gltf) */
    const txt=new TextDecoder().decode(u8);const j=JSON.parse(txt);return{json:j,bin:null}}
  const ver=dv.getUint32(4,true);if(ver!==2)throw new Error('glTF 2.0만 읽을 수 있습니다 (버전 '+ver+')');
  const len=Math.min(dv.getUint32(8,true),u8.byteLength);let off=12,json=null,bin=null;
  while(off+8<=len){const cl=dv.getUint32(off,true),ct=dv.getUint32(off+4,true),d=u8.subarray(off+8,off+8+cl);
    if(ct===0x4E4F534A)json=JSON.parse(new TextDecoder().decode(d));else if(ct===0x004E4942&&!bin)bin=d;off+=8+cl+((4-cl%4)%4)}
  if(!json)throw new Error('GLB 안에 JSON이 없습니다');return{json,bin};
}

/* ---------------- 파싱 ---------------- */
async function parse(bytes){
  const{json:j,bin}=splitGLB(bytes);
  if(!j.asset||String(j.asset.version||'').split('.')[0]!=='2')throw new Error('glTF 2.0 파일이 아닙니다');
  const req=(j.extensionsRequired||[]).filter(e=>e!=='KHR_materials_unlit'&&e!=='KHR_texture_transform');
  if(req.length)throw new Error('지원하지 않는 glTF 확장: '+req.join(', ')+' (압축된 모델은 압축을 풀고 내보내 주세요)');
  const buffers=(j.buffers||[]).map((b,i)=>{if(b.uri==null)return bin;if(/^data:/.test(b.uri))return dataUrlBytes(b.uri);throw new Error('바깥 파일(.bin)을 쓰는 .gltf는 읽을 수 없습니다 — .glb로 내보내 주세요')});
  const views=j.bufferViews||[];
  const viewBytes=vi=>{const v=views[vi],b=buffers[v.buffer||0];if(!b)throw new Error('버퍼가 비어 있습니다');return b.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)};
  /* 접근자 → 숫자 배열(Float32Array, 정규화 반영) 또는 인덱스(Uint32Array) */
  const accCache=new Map();
  function acc(ai,asInt){
    const key=ai+(asInt?'i':'f');if(accCache.has(key))return accCache.get(key);
    const a=j.accessors[ai],n=NC[a.type]||1,cnt=a.count,T=CT[a.componentType];if(!T)throw new Error('접근자 형식을 읽을 수 없습니다');
    const out=asInt?new Uint32Array(cnt*n):new Float32Array(cnt*n);
    if(a.bufferView!=null){
      const u=viewBytes(a.bufferView),bs=T.BYTES_PER_ELEMENT,stride=views[a.bufferView].byteStride||n*bs,base=a.byteOffset||0;
      const dv=new DataView(u.buffer,u.byteOffset,u.byteLength);
      const rd={5120:o=>dv.getInt8(o),5121:o=>dv.getUint8(o),5122:o=>dv.getInt16(o,true),5123:o=>dv.getUint16(o,true),5125:o=>dv.getUint32(o,true),5126:o=>dv.getFloat32(o,true)}[a.componentType];
      const div=!asInt&&a.normalized?NORMDIV[a.componentType]:0;
      for(let i=0;i<cnt;i++)for(let k=0;k<n;k++){let v=rd(base+i*stride+k*bs);if(div)v=Math.max(v/div,-1);out[i*n+k]=v}
    }
    if(a.sparse){const s=a.sparse,ix=s.indices,vl=s.values;
      const ia=accRaw(ix.bufferView,ix.byteOffset||0,ix.componentType,s.count,1),va=accRaw(vl.bufferView,vl.byteOffset||0,a.componentType,s.count,n);
      for(let i=0;i<s.count;i++)for(let k=0;k<n;k++)out[ia[i]*n+k]=va[i*n+k]}
    accCache.set(key,out);return out;
  }
  function accRaw(bv,bo,ct,cnt,n){const u=viewBytes(bv),T=CT[ct],o=new Float64Array(cnt*n),dv=new DataView(u.buffer,u.byteOffset,u.byteLength),bs=T.BYTES_PER_ELEMENT;
    const rd={5120:x=>dv.getInt8(x),5121:x=>dv.getUint8(x),5122:x=>dv.getInt16(x,true),5123:x=>dv.getUint16(x,true),5125:x=>dv.getUint32(x,true),5126:x=>dv.getFloat32(x,true)}[ct];
    for(let i=0;i<cnt*n;i++)o[i]=rd(bo+i*bs);return o}

  /* 그림 (텍스처) */
  const images=await Promise.all((j.images||[]).map(async im=>{
    try{let blob;
      if(im.bufferView!=null)blob=new Blob([viewBytes(im.bufferView)],{type:im.mimeType||'image/png'});
      else if(im.uri&&/^data:/.test(im.uri)){const u=dataUrlBytes(im.uri);blob=new Blob([u],{type:(/^data:([^;,]+)/.exec(im.uri)||[])[1]||'image/png'})}
      else return null;
      if(window.createImageBitmap)return await createImageBitmap(blob);
      return await new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=URL.createObjectURL(blob)});
    }catch(e){return null}}));
  const texImg=ti=>{const t=(j.textures||[])[ti];return t&&t.source!=null?images[t.source]||null:null};
  /* 재질 */
  const toS=c=>Math.round(Math.pow(Math.min(1,Math.max(0,c)),1/2.2)*255);
  const hex3=c=>'#'+[0,1,2].map(i=>toS(c[i]).toString(16).padStart(2,'0')).join('');
  const mats=(j.materials||[]).map((m,i)=>{const p=m.pbrMetallicRoughness||{},f=p.baseColorFactor||[1,1,1,1],r=p.roughnessFactor==null?1:p.roughnessFactor;
    const em=m.emissiveFactor||[0,0,0],unlit=!!(m.extensions&&m.extensions.KHR_materials_unlit)||(em[0]+em[1]+em[2]>1.5);
    return{name:m.name||'',color:hex3(f),alpha:f[3]==null?1:f[3],gloss:Math.max(0,Math.min(1,(1-r)*.8)),tex:p.baseColorTexture?texImg(p.baseColorTexture.index):null,unlit,key:'m'+i}});
  const defMat={name:'',color:'#cccccc',alpha:1,gloss:.15,tex:null,unlit:false,key:'md'};
  /* 메시 */
  let tris=0,verts=0;
  const meshes=(j.meshes||[]).map(me=>(me.primitives||[]).map(pr=>{
    if(pr.mode!=null&&pr.mode!==4)return null;const at=pr.attributes||{};if(at.POSITION==null)return null;
    const P0=acc(at.POSITION),nv=P0.length/3;
    let I=pr.indices!=null?acc(pr.indices,true):(()=>{const a=new Uint32Array(nv);for(let i=0;i<nv;i++)a[i]=i;return a})();
    let P=P0,N=at.NORMAL!=null?acc(at.NORMAL):null,U=at.TEXCOORD_0!=null?acc(at.TEXCOORD_0):null,C=null,J=null,W=null;
    if(at.COLOR_0!=null){const c=acc(at.COLOR_0),k=j.accessors[at.COLOR_0].type==='VEC3'?3:4;C=new Float32Array(nv*4);for(let i=0;i<nv;i++){C[i*4]=c[i*k];C[i*4+1]=c[i*k+1];C[i*4+2]=c[i*k+2];C[i*4+3]=k===4?c[i*k+3]:1}}
    if(at.JOINTS_0!=null&&at.WEIGHTS_0!=null){J=acc(at.JOINTS_0,true);W=acc(at.WEIGHTS_0)}
    if(!N){ /* 법선이 없으면 면마다 평평하게: 꼭짓점을 펼침 */
      const nP=new Float32Array(I.length*3),nN=new Float32Array(I.length*3),nU=U?new Float32Array(I.length*2):null,nC=C?new Float32Array(I.length*4):null,nJ=J?new Uint32Array(I.length*4):null,nW=W?new Float32Array(I.length*4):null;
      for(let t=0;t<I.length;t+=3){const a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3;
        const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];
        let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;
        for(let k=0;k<3;k++){const s=I[t+k],d=t+k;nP.set(P.subarray(s*3,s*3+3),d*3);nN[d*3]=nx;nN[d*3+1]=ny;nN[d*3+2]=nz;
          if(nU)nU.set(U.subarray(s*2,s*2+2),d*2);if(nC)nC.set(C.subarray(s*4,s*4+4),d*4);if(nJ)nJ.set(J.subarray(s*4,s*4+4),d*4);if(nW)nW.set(W.subarray(s*4,s*4+4),d*4)}}
      P=nP;N=nN;U=nU;C=nC;J=nJ;W=nW;I=new Uint32Array(I.length);for(let i=0;i<I.length;i++)I[i]=i;
    }
    /* UV: glTF는 왼쪽 위가 (0,0) — render3d 텍스처는 위아래를 뒤집어 올리므로 v를 뒤집음 */
    let UV=null;if(U){UV=new Float32Array(U.length);for(let i=0;i<U.length;i+=2){UV[i]=U[i];UV[i+1]=1-U[i+1]}}
    const m=pr.material!=null&&mats[pr.material]?mats[pr.material]:defMat;
    let b0=[Infinity,Infinity,Infinity],b1=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<P.length;i+=3)for(let k=0;k<3;k++){const v=P[i+k];if(v<b0[k])b0[k]=v;if(v>b1[k])b1[k]=v}
    tris+=I.length/3;verts+=P.length/3;
    return{p:P,n:N,u:UV,c:C,i:I,j:J,w:W,mat:m,b:[b0,b1]};
  }).filter(Boolean));
  /* 노드 */
  const nodes=(j.nodes||[]).map((n,i)=>{const o={i,name:n.name||'',kids:n.children||[],mesh:n.mesh,skin:n.skin,parent:-1};
    if(n.matrix){o.mat=Float32Array.from(n.matrix)}else{o.t=n.translation||[0,0,0];o.r=n.rotation||[0,0,0,1];o.s=n.scale||[1,1,1]}return o});
  nodes.forEach(n=>n.kids.forEach(k=>{if(nodes[k])nodes[k].parent=n.i}));
  const sc=(j.scenes||[])[j.scene||0];const roots=sc&&sc.nodes?sc.nodes.slice():nodes.filter(n=>n.parent<0).map(n=>n.i);
  /* 스킨 */
  const skins=(j.skins||[]).map(s=>({joints:s.joints||[],ibm:s.inverseBindMatrices!=null?acc(s.inverseBindMatrices):null}));
  /* 애니메이션 */
  const anims=(j.animations||[]).map((a,ai)=>{let dur=0;
    const ch=(a.channels||[]).map(c=>{const s=a.samplers[c.sampler],tg=c.target||{};if(tg.node==null||!['translation','rotation','scale'].includes(tg.path))return null;
      const t=acc(s.input),v=acc(s.output),n=tg.path==='rotation'?4:3;if(t.length)dur=Math.max(dur,t[t.length-1]);
      return{node:tg.node,path:tg.path,t,v,n,ip:s.interpolation||'LINEAR'}}).filter(Boolean);
    return{name:a.name||('Anim '+(ai+1)),dur:Math.max(dur,1e-3),ch}});
  const md={nodes,roots,meshes,skins,anims,mats,tris,verts,ver:0};
  md.bounds=restBounds(md);
  return md;
}

/* ---------------- 수학 (열 우선 4×4) ---------------- */
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3]}return o}
function compose(t,q,s){const[x,y,z,w]=q,x2=x+x,y2=y+y,z2=z+z,xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2,wx=w*x2,wy=w*y2,wz=w*z2,o=new Float32Array(16);
  o[0]=(1-(yy+zz))*s[0];o[1]=(xy+wz)*s[0];o[2]=(xz-wy)*s[0];o[4]=(xy-wz)*s[1];o[5]=(1-(xx+zz))*s[1];o[6]=(yz+wx)*s[1];o[8]=(xz+wy)*s[2];o[9]=(yz-wx)*s[2];o[10]=(1-(xx+yy))*s[2];o[12]=t[0];o[13]=t[1];o[14]=t[2];o[15]=1;return o}
const FLIPX=(()=>{const o=new Float32Array(16);o[0]=-1;o[5]=o[10]=o[15]=1;return o})();
function slerp(a,b,t){let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],bb=b;if(d<0){d=-d;bb=[-b[0],-b[1],-b[2],-b[3]]}
  let k0,k1;if(d>.9995){k0=1-t;k1=t}else{const th=Math.acos(d),s=Math.sin(th);k0=Math.sin((1-t)*th)/s;k1=Math.sin(t*th)/s}
  const o=[a[0]*k0+bb[0]*k1,a[1]*k0+bb[1]*k1,a[2]*k0+bb[2]*k1,a[3]*k0+bb[3]*k1],l=Math.hypot(...o)||1;return o.map(v=>v/l)}
function sample(c,time){
  const t=c.t,n=c.n,cub=c.ip==='CUBICSPLINE',val=k=>{const o=[];const base=cub?(k*3+1)*n:k*n;for(let i=0;i<n;i++)o.push(c.v[base+i]);return o};
  if(time<=t[0]||t.length===1)return val(0);if(time>=t[t.length-1])return val(t.length-1);
  let lo=0,hi=t.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(t[m]<=time)lo=m;else hi=m}
  if(c.ip==='STEP')return val(lo);const f=(time-t[lo])/((t[hi]-t[lo])||1),a=val(lo),b=val(hi);
  if(n===4)return slerp(a,b,f);return a.map((v,i)=>v+(b[i]-v)*f);
}
/* 노드별 세계 행렬 (glTF 공간) */
function pose(md,anim,time){
  const loc=md.nodes.map(n=>n.mat?null:{t:n.t.slice(),r:n.r.slice(),s:n.s.slice()});
  if(anim){const tt=((time%anim.dur)+anim.dur)%anim.dur;for(const c of anim.ch){const L=loc[c.node];if(!L)continue;const v=sample(c,tt);
    if(c.path==='translation')L.t=v;else if(c.path==='rotation')L.r=v;else L.s=v}}
  const W=new Array(md.nodes.length);
  const walk=(i,PM)=>{const n=md.nodes[i];if(!n)return;const L=loc[i],M=n.mat?n.mat:compose(L.t,L.r,L.s);W[i]=PM?mul(PM,M):M;n.kids.forEach(k=>walk(k,W[i]))};
  md.roots.forEach(r=>walk(r,null));
  return W;
}
function tpt(M,x,y,z){return[M[0]*x+M[4]*y+M[8]*z+M[12],M[1]*x+M[5]*y+M[9]*z+M[13],M[2]*x+M[6]*y+M[10]*z+M[14]]}
function restBounds(md){
  const W=pose(md,null,0);let b0=[Infinity,Infinity,Infinity],b1=[-Infinity,-Infinity,-Infinity];
  md.nodes.forEach((n,i)=>{if(n.mesh==null||!W[i])return;(md.meshes[n.mesh]||[]).forEach(pr=>{
    const M=n.skin!=null?mul(FLIPX,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])):mul(FLIPX,W[i]);
    for(let c=0;c<8;c++){const p=tpt(M,pr.b[c&1][0],pr.b[c>>1&1][1],pr.b[c>>2&1][2]);for(let k=0;k<3;k++){b0[k]=Math.min(b0[k],p[k]);b1[k]=Math.max(b1[k],p[k])}}})});
  if(!isFinite(b0[0]))return[[-.5,0,-.5],[.5,1,.5]];return[b0,b1];
}

/* ---------------- 등록 (render3d 도형으로) ---------------- */
let seq=0;
function regShape(key,G,b,dyn){const S=R3()&&R3().shapes;if(!S)return;const e=S[key];if(e&&!dyn)return;
  S[key]=Object.assign(e||{},{mk:()=>G,b,custom:true,ver:dyn?(e&&e.ver||0)+1:1})}
function register(id,md){
  md.id=id;md.key='mdl'+(++seq);
  md.meshes.forEach((prs,mi)=>prs.forEach((pr,pi)=>{pr.key=md.key+':'+mi+':'+pi;if(!pr.j)regShape(pr.key,{p:pr.p,n:pr.n,u:pr.u||new Float32Array(pr.p.length/3*2),c:pr.c,i:pr.i},pr.b)}));
  /* 모델 전체 경계 상자 (고르기 · 선택 상자 · 콜라이더 자동 크기) — 그리지는 않음 */
  const S=R3()&&R3().shapes;if(S)S[md.key]={b:md.bounds,custom:true};
}
/* 스킨 메시: 오브젝트마다 꼭짓점을 계산해 동적 도형으로 */
function skinned(md,pr,skin,W,instKey){
  const sk=md.skins[skin];if(!sk)return null;const J=sk.joints.map((jn,k)=>{const M=W[jn]||new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);return sk.ibm?mul(M,sk.ibm.subarray(k*16,k*16+16)):M});
  const nv=pr.p.length/3,P=new Float32Array(nv*3),N=new Float32Array(nv*3);
  for(let v=0;v<nv;v++){let px=0,py=0,pz=0,nx=0,ny=0,nz=0;const x=pr.p[v*3],y=pr.p[v*3+1],z=pr.p[v*3+2],a=pr.n[v*3],b=pr.n[v*3+1],c=pr.n[v*3+2];
    for(let k=0;k<4;k++){const w=pr.w[v*4+k];if(!w)continue;const M=J[pr.j[v*4+k]];if(!M)continue;
      px+=w*(M[0]*x+M[4]*y+M[8]*z+M[12]);py+=w*(M[1]*x+M[5]*y+M[9]*z+M[13]);pz+=w*(M[2]*x+M[6]*y+M[10]*z+M[14]);
      nx+=w*(M[0]*a+M[4]*b+M[8]*c);ny+=w*(M[1]*a+M[5]*b+M[9]*c);nz+=w*(M[2]*a+M[6]*b+M[10]*c)}
    P[v*3]=px;P[v*3+1]=py;P[v*3+2]=pz;N[v*3]=nx;N[v*3+1]=ny;N[v*3+2]=nz}
  const key=instKey+':'+pr.key;regShape(key,{p:P,n:N,u:pr.u||new Float32Array(nv*2),c:pr.c,i:pr.i},pr.b,true);return key;
}

/* ---------------- 그릴 목록 ---------------- */
function animOf(md,name){if(!md||!md.anims.length||name==='')return null;if(name==null)return null;const a=md.anims.find(x=>x.name===name);return a||null}
/* opt: {anim:이름, time:초, color:'#rrggbb'(재질 색 곱하기 · 비우면 원래 색), gloss, unlit, cast, skinKey} */
function items(md,id,objM,opt){
  opt=opt||{};const M=R3().math,an=animOf(md,opt.anim),W=pose(md,an,+opt.time||0),out=[];
  const base=M.mul(objM,FLIPX);
  /* 첫 아이템 = 모델 전체 상자 (그리지 않음 · 선택 상자용) */
  out.push({id,shape:md.key,M:objM,color:'#ffffff',cast:false,bounds:true});
  md.nodes.forEach((n,ni)=>{if(n.mesh==null||!W[ni])return;(md.meshes[n.mesh]||[]).forEach(pr=>{
    let key=pr.key,Mx;
    if(pr.j&&n.skin!=null){key=skinned(md,pr,n.skin,W,(opt.skinKey||id));Mx=base}else Mx=M.mul(base,W[ni]);
    if(!key)return;const m=pr.mat;
    out.push({id,shape:key,M:Mx,color:opt.tint?mixHex(m.color,opt.tint):m.color,gloss:opt.gloss!=null?opt.gloss:m.gloss,unlit:opt.unlit||m.unlit,cast:opt.cast!==false,
      tex:m.tex?{key:'m3d:'+md.key+':'+m.key,src:m.tex,repeat:true}:null,part:true});
  })});
  return out;
}
const mixHex=(a,b)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),A=p(a),B=p(b);return'#'+A.map((v,i)=>Math.round(v*B[i]*255).toString(16).padStart(2,'0')).join('')};

/* ---------------- 읽기 · 보관 ---------------- */
const cache=new Map(),pend=new Map(),bad=new Map();
async function load(id,src){
  if(cache.has(id))return cache.get(id);if(pend.has(id))return pend.get(id);
  const p=(async()=>{const md=await parse(dataUrlBytes(src));register(id,md);cache.set(id,md);pend.delete(id);bad.delete(id);try{window.dispatchEvent(new CustomEvent('m3d:loaded',{detail:{id}}))}catch(_){}return md})();
  pend.set(id,p);p.catch(e=>{pend.delete(id);bad.set(id,String(e&&e.message||e))});return p;
}
function get(id,src){if(cache.has(id))return cache.get(id);if(src&&!pend.has(id)&&!bad.has(id))load(id,src).catch(()=>{});return null}
function forget(id){const md=cache.get(id);cache.delete(id);bad.delete(id);if(md&&R3()&&R3().shapes){const S=R3().shapes;Object.keys(S).forEach(k=>{if(k===md.key||k.startsWith(md.key+':'))delete S[k]})}}
function info(md){const b=md.bounds;return{tris:Math.round(md.tris),verts:md.verts,mats:md.mats.length,anims:md.anims.map(a=>a.name),durs:md.anims.map(a=>a.dur),dims:[0,1,2].map(k=>+(b[1][k]-b[0][k]).toFixed(3)),bounds:b,skinned:md.skins.length>0}}
/* 바이트만 보고 확인 (가져오기 전에) */
async function check(src){const md=await parse(dataUrlBytes(src));return info(md)}
/* 미리보기 그림 (작은 PNG data URL) — 그림판 하나를 계속 다시 씀 (WebGL 그림판을 자꾸 만들면 브라우저가 3D를 막을 수 있음) */
let thumbR=null;
function thumb(md,size){
  try{size=size||128;if(!thumbR||thumbR.lost())thumbR=R3().create();const r=thumbR;if(!r)return'';const b=md.bounds,c=[(b[0][0]+b[1][0])/2,(b[0][1]+b[1][1])/2,(b[0][2]+b[1][2])/2],R=Math.max(b[1][0]-b[0][0],b[1][1]-b[0][1],b[1][2]-b[0][2])||1;
    const M=R3().math,I=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    const its=items(md,'thumb',I,{anim:null,cast:false,skinKey:'thumb'}),d=R*1.7,rx=22,ry=-35,f=M.m3v(M.rot3(rx,ry,0),[0,0,1]);
    const cam={pos:[c[0]-f[0]*d,c[1]-f[1]*d,c[2]-f[2]*d],rot:[rx,ry,0],fov:40};
    r.render({W:size,H:size,cam,items:its,lights:[{kind:'directional',dir:M.m3v(M.rot3(50,-30,0),[0,0,1]),color:'#ffffff',intensity:1}],sky:{mode:'color',color:'#2a2d35'},amb:1});
    return r.canvas.toDataURL('image/png');
  }catch(e){return''}
}

/* ======================================================================
 *  다른 3D 파일 → GLB 로 바꾸기 (엔진은 GLB 하나로 보관 · 그림)
 *  · .obj (+ 함께 끌어 온 .mtl · 텍스처 그림) · .stl (글자 · 바이너리) · .ply (글자 · 바이너리, 꼭짓점 색)
 *  · .gltf + 함께 끌어 온 .bin · 텍스처 (바깥 파일을 안에 넣음)
 *  · .blend · .fbx · .dae · .3ds · .max · .c4d · .ma/.mb 는 읽지 못함 → 안내 글 (블렌더에서 glTF로 내보내기)
 * ====================================================================== */
const NOPE={blend:'Blender',fbx:'FBX',dae:'Collada',['3ds']:'3DS',max:'3ds Max',c4d:'Cinema 4D',ma:'Maya',mb:'Maya',usd:'USD',usdz:'USDZ',x3d:'X3D',skp:'SketchUp'};
const extOf=n=>(/\.([a-z0-9]+)$/i.exec(n||'')||[])[1]?.toLowerCase()||'';
const baseOf=n=>String(n||'').split(/[\\/]/).pop().toLowerCase();
const u8ToB64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
/* 메시 목록 → GLB 바이트.  parts:[{name, p:Float32Array, n?, u?, c?(RGBA float), i?:Uint32Array, color:[r,g,b](0~1 sRGB), img?:{bytes,mime}}] */
function writeGLB(parts,name){
  const chunks=[],views=[],accs=[],meshes=[],nodes=[],mats=[],images=[],textures=[];let len=0;
  const push=(u8,target)=>{while(len%4){chunks.push(new Uint8Array(1));len++}const off=len;chunks.push(u8);len+=u8.byteLength;const v={buffer:0,byteOffset:off,byteLength:u8.byteLength};if(target)v.target=target;views.push(v);return views.length-1};
  const acc=(arr,type,ct,mm)=>{const n={VEC2:2,VEC3:3,VEC4:4,SCALAR:1}[type],bv=push(new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),ct===5125?34963:34962);
    const a={bufferView:bv,componentType:ct,count:arr.length/n,type};if(mm){a.min=[];a.max=[];for(let k=0;k<n;k++){let lo=Infinity,hi=-Infinity;for(let i=k;i<arr.length;i+=n){if(arr[i]<lo)lo=arr[i];if(arr[i]>hi)hi=arr[i]}a.min.push(lo);a.max.push(hi)}}accs.push(a);return accs.length-1};
  const lin=c=>Math.pow(Math.max(0,Math.min(1,c)),2.2);
  parts.forEach((pt,k)=>{if(!pt.p||!pt.p.length)return;
    const attr={POSITION:acc(pt.p,'VEC3',5126,true)};if(pt.n)attr.NORMAL=acc(pt.n,'VEC3',5126);if(pt.u)attr.TEXCOORD_0=acc(pt.u,'VEC2',5126);if(pt.c)attr.COLOR_0=acc(pt.c,'VEC4',5126);
    const m={name:pt.mat||('mat'+k),pbrMetallicRoughness:{baseColorFactor:[lin(pt.color?pt.color[0]:.8),lin(pt.color?pt.color[1]:.8),lin(pt.color?pt.color[2]:.8),1],metallicFactor:0,roughnessFactor:.7}};
    if(pt.img){images.push({bufferView:push(pt.img.bytes),mimeType:pt.img.mime});textures.push({source:images.length-1});m.pbrMetallicRoughness.baseColorTexture={index:textures.length-1}}
    mats.push(m);const prim={attributes:attr,material:mats.length-1};if(pt.i)prim.indices=acc(pt.i,'SCALAR',5125);
    meshes.push({name:pt.name||('mesh'+k),primitives:[prim]});nodes.push({name:pt.name||('mesh'+k),mesh:meshes.length-1})});
  if(!meshes.length)throw new Error('삼각형이 없습니다');
  const j={asset:{version:'2.0',generator:'Thaniya Engine'},scene:0,scenes:[{name:name||'scene',nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials:mats,accessors:accs,bufferViews:views,buffers:[{byteLength:0}]};
  if(images.length){j.images=images;j.textures=textures}
  while(len%4){chunks.push(new Uint8Array(1));len++}j.buffers[0].byteLength=len;
  let js=new TextEncoder().encode(JSON.stringify(j));const pad=(4-js.length%4)%4;if(pad){const t=new Uint8Array(js.length+pad);t.set(js);t.fill(32,js.length);js=t}
  const out=new Uint8Array(12+8+js.length+8+len),dv=new DataView(out.buffer);
  dv.setUint32(0,0x46546C67,true);dv.setUint32(4,2,true);dv.setUint32(8,out.length,true);dv.setUint32(12,js.length,true);dv.setUint32(16,0x4E4F534A,true);out.set(js,20);
  let o=20+js.length;dv.setUint32(o,len,true);dv.setUint32(o+4,0x004E4942,true);o+=8;for(const c of chunks){out.set(c,o);o+=c.byteLength}
  return out;
}
/* Z가 위인 파일(STL · PLY 대부분) → Y가 위로 */
function zUp(p){for(let i=0;i<p.length;i+=3){const y=p[i+1];p[i+1]=p[i+2];p[i+2]=-y}}
function mimeOfName(n){const e=extOf(n);return e==='jpg'||e==='jpeg'?'image/jpeg':e==='webp'?'image/webp':'image/png'}
/* ---- OBJ + MTL ---- */
function parseMTL(txt){const M={};let cur=null;
  for(const raw of txt.split(/\r?\n/)){const l=raw.trim();if(!l||l[0]==='#')continue;const sp=l.split(/\s+/),k=sp[0].toLowerCase();
    if(k==='newmtl'){cur=M[l.slice(7).trim()]={color:[.8,.8,.8]}}else if(!cur)continue;else if(k==='kd')cur.color=[+sp[1],+sp[2],+sp[3]].map(v=>isFinite(v)?v:.8);else if(k==='map_kd')cur.map=baseOf(sp[sp.length-1])}
  return M}
function parseOBJ(txt,mtl,imgs){
  const V=[],N=[],T=[],C=[],groups=new Map();let mat='',hasVC=false;
  const grp=()=>{let g=groups.get(mat);if(!g){g={p:[],n:[],u:[],c:[],hasN:true,hasU:true};groups.set(mat,g)}return g};
  const idx=(s,len)=>{const v=parseInt(s,10);return v<0?len+v:v-1};
  for(const raw of txt.split(/\r?\n/)){const l=raw.trim();if(!l||l[0]==='#')continue;const sp=l.split(/\s+/),k=sp[0];
    if(k==='v'){V.push(+sp[1],+sp[2],+sp[3]);if(sp.length>=7){C.push(+sp[4],+sp[5],+sp[6]);hasVC=true}else C.push(1,1,1)}
    else if(k==='vn')N.push(+sp[1],+sp[2],+sp[3]);else if(k==='vt')T.push(+sp[1],+(sp[2]||0));
    else if(k==='usemtl')mat=l.slice(7).trim();
    else if(k==='f'){const g=grp(),vs=sp.slice(1).map(s=>s.split('/'));
      for(let t=1;t+1<vs.length;t++)for(const q of[vs[0],vs[t],vs[t+1]]){const vi=idx(q[0],V.length/3);g.p.push(V[vi*3],V[vi*3+1],V[vi*3+2]);g.c.push(C[vi*3]??1,C[vi*3+1]??1,C[vi*3+2]??1,1);
        if(q[1]){const ti=idx(q[1],T.length/2);g.u.push(T[ti*2],1-T[ti*2+1])}else g.hasU=false;
        if(q[2]){const ni=idx(q[2],N.length/3);g.n.push(N[ni*3],N[ni*3+1],N[ni*3+2])}else g.hasN=false}}}
  const parts=[];
  for(const[m,g]of groups){if(!g.p.length)continue;const d=mtl[m]||{},im=d.map&&imgs[d.map];
    parts.push({name:m||'mesh',mat:m,p:new Float32Array(g.p),n:g.hasN&&g.n.length===g.p.length?new Float32Array(g.n):null,u:g.hasU&&g.u.length?new Float32Array(g.u):null,c:hasVC?new Float32Array(g.c):null,color:d.color||[.8,.8,.8],img:im&&g.hasU?im:null})}
  return parts;
}
/* ---- STL ---- */
function parseSTL(u8){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),nt=u8.byteLength>=84?dv.getUint32(80,true):0;
  if(u8.byteLength>=84&&84+nt*50===u8.byteLength){const p=new Float32Array(nt*9),n=new Float32Array(nt*9);
    for(let t=0;t<nt;t++){const o=84+t*50;const nx=dv.getFloat32(o,true),ny=dv.getFloat32(o+4,true),nz=dv.getFloat32(o+8,true);
      for(let k=0;k<3;k++){for(let a=0;a<3;a++)p[t*9+k*3+a]=dv.getFloat32(o+12+k*12+a*4,true);n[t*9+k*3]=nx;n[t*9+k*3+1]=ny;n[t*9+k*3+2]=nz}}
    const ok=Array.prototype.some.call(n,v=>v!==0);zUp(p);if(ok)zUp(n);return[{name:'stl',p,n:ok?n:null,color:[.75,.75,.78]}]}
  const txt=new TextDecoder().decode(u8),P=[];for(const m of txt.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g))P.push(+m[1],+m[2],+m[3]);
  const p=new Float32Array(P);zUp(p);return[{name:'stl',p,color:[.75,.75,.78]}];
}
/* ---- PLY ---- */
function parsePLY(u8){
  let he=-1;for(let i=0;i<Math.min(u8.length-10,65536);i++){if(u8[i]===101&&new TextDecoder().decode(u8.subarray(i,i+10))==='end_header'){he=i;break}}
  if(he<0)throw new Error('PLY 머리글이 없습니다');let body=he+10;if(u8[body]===13)body++;if(u8[body]===10)body++;
  const head=new TextDecoder().decode(u8.subarray(0,he)).split(/\r?\n/),els=[];let fmt='ascii';
  for(const l of head){const s=l.trim().split(/\s+/);if(s[0]==='format')fmt=s[1];else if(s[0]==='element')els.push({name:s[1],n:+s[2],props:[]});else if(s[0]==='property'&&els.length)els[els.length-1].props.push(s[1]==='list'?{list:true,ct:s[2],t:s[3],name:s[4]}:{t:s[1],name:s[2]})}
  const SZ={char:1,uchar:1,int8:1,uint8:1,short:2,ushort:2,int16:2,uint16:2,int:4,uint:4,int32:4,uint32:4,float:4,float32:4,double:8,float64:8};
  const le=fmt!=='binary_big_endian',dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);let off=body;
  const rd=t=>{let v;switch(t){case'char':case'int8':v=dv.getInt8(off);break;case'uchar':case'uint8':v=dv.getUint8(off);break;case'short':case'int16':v=dv.getInt16(off,le);break;case'ushort':case'uint16':v=dv.getUint16(off,le);break;
    case'int':case'int32':v=dv.getInt32(off,le);break;case'uint':case'uint32':v=dv.getUint32(off,le);break;case'double':case'float64':v=dv.getFloat64(off,le);break;default:v=dv.getFloat32(off,le)}off+=SZ[t]||4;return v};
  let tok=null,ti=0;if(fmt==='ascii')tok=new TextDecoder().decode(u8.subarray(body)).trim().split(/\s+/);
  const next=t=>fmt==='ascii'?+tok[ti++]:rd(t);
  const V=[],Cc=[],F=[];let hasC=false;
  for(const e of els){for(let i=0;i<e.n;i++){const r={};for(const p of e.props){if(p.list){const c=next(p.ct),a=[];for(let k=0;k<c;k++)a.push(next(p.t));r[p.name]=a}else r[p.name]=next(p.t)}
    if(e.name==='vertex'){V.push(r.x,r.y,r.z);if(r.red!=null){hasC=true;const s=e.props.find(q=>q.name==='red').t.includes('float')?1:255;Cc.push(r.red/s,r.green/s,r.blue/s,1)}else Cc.push(1,1,1,1)}
    else if(e.name==='face'){const a=r.vertex_indices||r.vertex_index||[];for(let t=1;t+1<a.length;t++)F.push(a[0],a[t],a[t+1])}}}
  const p=new Float32Array(V);zUp(p);
  return[{name:'ply',p,c:hasC?new Float32Array(Cc):null,i:new Uint32Array(F),color:hasC?[1,1,1]:[.75,.75,.78]}];
}
/* ---- glTF + 바깥 파일 (.bin · 그림) ---- */
async function inlineGLTF(txt,files){
  const j=JSON.parse(txt),find=u=>files[baseOf(decodeURIComponent(u))];
  for(const b of j.buffers||[]){if(b.uri&&!/^data:/.test(b.uri)){const f=find(b.uri);if(!f)throw new Error('.gltf가 쓰는 파일이 없습니다: '+b.uri+' — 함께 끌어다 놓아 주세요');b.uri='data:application/octet-stream;base64,'+u8ToB64(new Uint8Array(await f.arrayBuffer()))}}
  for(const im of j.images||[]){if(im.uri&&!/^data:/.test(im.uri)){const f=find(im.uri);if(!f){delete im.uri;continue}im.uri='data:'+(f.type||mimeOfName(f.name))+';base64,'+u8ToB64(new Uint8Array(await f.arrayBuffer()))}}
  return new TextEncoder().encode(JSON.stringify(j));
}
/* files: File[] (같이 끌어 온 것 전부) → [{name, src:GLB data URL, size, from}] · 못 읽는 것은 {name, err} */
const MODEL_EXT=/\.(glb|gltf|obj|stl|ply)$/i;
async function convertFiles(files){
  const byName={};files.forEach(f=>byName[baseOf(f.name)]=f);
  const out=[];
  for(const f of files){const e=extOf(f.name),nm=f.name.replace(/\.[^.]+$/,'');
    if(NOPE[e]){out.push({name:f.name,err:NOPE[e],nope:true});continue}
    if(!MODEL_EXT.test(f.name))continue;
    try{let bytes;
      if(e==='glb')bytes=new Uint8Array(await f.arrayBuffer());
      else if(e==='gltf')bytes=await inlineGLTF(await f.text(),byName);
      else{let parts;
        if(e==='obj'){const txt=await f.text();let mtl={};const libs=[...txt.matchAll(/^\s*mtllib\s+(.+)$/gm)].map(m=>baseOf(m[1].trim()));
          for(const l of libs){const mf=byName[l];if(mf)Object.assign(mtl,parseMTL(await mf.text()))}
          const imgs={};for(const k in mtl){const mp=mtl[k].map;if(mp&&byName[mp]&&!imgs[mp])imgs[mp]={bytes:new Uint8Array(await byName[mp].arrayBuffer()),mime:byName[mp].type||mimeOfName(mp)}}
          parts=parseOBJ(txt,mtl,imgs)}
        else if(e==='stl')parts=parseSTL(new Uint8Array(await f.arrayBuffer()));
        else parts=parsePLY(new Uint8Array(await f.arrayBuffer()));
        bytes=writeGLB(parts,nm)}
      await parse(bytes);   /* 읽을 수 있는지 미리 확인 */
      out.push({name:nm,src:'data:model/gltf-binary;base64,'+(e==='gltf'?u8ToB64(bytes):u8ToB64(bytes)),size:bytes.byteLength,from:e,fmt:e==='gltf'?'gltf':'glb'});
      if(e==='gltf')out[out.length-1].src='data:model/gltf+json;base64,'+u8ToB64(bytes);
    }catch(err){out.push({name:f.name,err:String(err&&err.message||err)})}
  }
  return out;
}
/* 함께 끌어 온 파일 중 3D 모델에 딸린 것(.mtl · .bin · .obj가 쓰는 그림)은 다른 가져오기에서 빼야 함 */
function sideFiles(files){const used=new Set();const names=files.map(f=>baseOf(f.name));
  if(files.some(f=>/\.(obj|gltf)$/i.test(f.name)))files.forEach(f=>{if(/\.(mtl|bin)$/i.test(f.name))used.add(f)});
  return{used,async refs(){ /* obj/mtl·gltf가 이름으로 부르는 그림 */
    const set=new Set();for(const f of files){if(/\.mtl$/i.test(f.name)){for(const m of(await f.text()).matchAll(/^\s*map_\w+\s+(.+)$/gim))set.add(baseOf(m[1].trim().split(/\s+/).pop()))}
      if(/\.gltf$/i.test(f.name)){try{const j=JSON.parse(await f.text());(j.images||[]).forEach(i=>i.uri&&!/^data:/.test(i.uri)&&set.add(baseOf(decodeURIComponent(i.uri))))}catch(e){}}}
    files.forEach((f,i)=>{if(set.has(names[i]))used.add(f)});return used}}}

window.M3D={convertFiles,sideFiles,writeGLB,NOPE,MODEL_EXT,parse,load,get,forget,items,info,check,thumb,pose,animOf,isBad:id=>bad.get(id)||null,dataUrlBytes};
})();

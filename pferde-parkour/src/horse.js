'use strict';
/* Pferd = Gelenkpunkte. Laufanimation setzt sie, beim Sturz simuliert sie eine Ragdoll. */
const SKINS={
  braun:{name:'Brauner',coat:0x8a3d22,mane:0x1d1412,low:0x1f1716,level:1},
  schimmel:{name:'Schimmel',coat:0xe4e4e8,mane:0xf6f6f6,low:0xb9bcc4,level:3},
  palomino:{name:'Palomino',coat:0xd6a04c,mane:0xf6ead0,low:0xc08c3e,level:4},
  schecke:{name:'Schecke',coat:0x4a2c22,mane:0x201512,low:0xeeeae4,patch:0xf1ede6,level:6},
  rappe:{name:'Rappe',coat:0x2b2a30,mane:0x141318,low:0x1a191e,level:8},
  einhorn:{name:'Einhorn',coat:0xf7e9f6,mane:0xff77c8,low:0xc9a4ff,horn:true,level:12}
};
const HATS={
  keiner:{name:'Ohne',icon:'🚫',level:1}, weihnacht:{name:'Weihnachtsmütze',icon:'🎅',level:2},
  party:{name:'Partyhut',icon:'🎉',level:5}, zylinder:{name:'Zylinder',icon:'🎩',level:7},
  krone:{name:'Krone',icon:'👑',level:10}
};
const XP_PER_LEVEL=200;
const levelOf=xp=>1+Math.floor((xp||0)/XP_PER_LEVEL);
const XP_FOR_PLACE=[100,70,50,35];

/* 0 hipL 1 hipR 2 shL 3 shR 4 headBase 5 nose 6 tailMid 7 tailEnd, 8.. Knie/Huf für HL,HR,VL,VR */
const REST=[
  [ .22,1.12,-.55],[-.22,1.12,-.55],[ .22,1.15,.50],[-.22,1.15,.50],
  [0,1.90,.98],[0,1.66,1.42],[0,1.12,-1.18],[0,.52,-1.36],
  [ .24,.60,-.66],[ .24,.07,-.58],[-.24,.60,-.66],[-.24,.07,-.58],
  [ .24,.60,.56],[ .24,.07,.60],[-.24,.60,.56],[-.24,.07,.60]];

function poseRun(x,y,z,phase,speed,vy,grounded,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw), k=Math.min(1,speed/8);
  const bob=grounded?Math.abs(Math.sin(phase))*.09*k:0, pitch=grounded?Math.sin(phase)*.05*k:Math.max(-.28,Math.min(.34,vy*.035));
  return REST.map((r,i)=>{
    let [px,py,pz]=r;
    if(i>=8){
      const leg=(i-8)>>1, hoof=(i-8)&1, off=[0,.7,3.3,4.0][leg], ph=phase+off;
      if(grounded){ const sw=Math.sin(ph)*.48*k, lift=Math.max(0,Math.cos(ph))*.34*k;
        pz+=sw*(hoof?1:.45); py+=lift*(hoof?1:.4); if(hoof)pz-=lift*(leg>1?.3:.1); }
      else { const front=leg>1; if(hoof){py+=.48;pz+=front?-.12:-.42;} else {py+=.14;pz+=front?.25:-.2;} }
    }
    if(i===7){px+=Math.sin(phase*.7)*.12;py+=.3*k;pz-=.25*k;} if(i===6)py+=.1*k;
    py+=bob+(pz)*pitch;
    return [x+px*c+pz*s, y+py, z-px*s+pz*c];
  });
}

function makeRagdoll(joints,vel){
  const pts=joints.map((p,i)=>{const spread=(i>=4&&i<=5)?1.15:(i<2?.8:1);
    const v=[vel[0]*spread+(Math.random()-.5)*1.5, vel[1]+(i<6&&i>1?1.2:2.8)+(Math.random()-.5), vel[2]*spread];
    return {p:p.slice(),o:[p[0]-v[0]/60,p[1]-v[1]/60,p[2]-v[2]/60]};});
  const sticks=[];
  const add=(a,b,k=1)=>sticks.push([a,b,V.len(V.sub(REST[a],REST[b])),k]);
  [[0,1],[2,3],[0,2],[1,3],[0,3],[1,2]].forEach(([a,b])=>add(a,b));
  add(2,4);add(3,4);add(4,5);add(2,5,.15);add(3,5,.15);add(0,4,.08);add(1,4,.08);
  add(0,6);add(1,6);add(6,7);add(2,6,.2);
  for(const [hip,knee,hoof] of [[0,8,9],[1,10,11],[2,12,13],[3,14,15]]){add(hip,knee);add(knee,hoof);add(hip,hoof,.04);}
  for(const [a,b] of [[0,12],[1,14],[2,8],[3,10]])add(a,b,.03);
  return {pts,sticks,acc:0};
}
function stepRagdoll(world,rd,dt){
  rd.acc+=dt; const h=1/60;
  while(rd.acc>=h){ rd.acc-=h;
    for(const q of rd.pts){const p=q.p,o=q.o; const wet=p[1]<WATER_Y;
      const d=wet?.86:.995;
      const n=[p[0]+(p[0]-o[0])*d,p[1]+(p[1]-o[1])*d+(wet?6:-GRAVITY)*h*h,p[2]+(p[2]-o[2])*d];
      q.o=p;q.p=n;}
    for(let it=0;it<5;it++)for(const [a,b,len,k] of rd.sticks){
      const A=rd.pts[a].p,B=rd.pts[b].p,dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],l=Math.hypot(dx,dy,dz)||1e-4,f=(l-len)/l*.5*k;
      A[0]+=dx*f;A[1]+=dy*f;A[2]+=dz*f;B[0]-=dx*f;B[1]-=dy*f;B[2]-=dz*f;}
    for(const q of rd.pts){const p=q.p;
      const g=groundAt(world,p[0],p[2],q.o[1]+.25,.05);
      if(g!==null&&p[1]<g+.1&&q.o[1]>g-.2){p[1]=g+.1;q.o=[p[0]-(p[0]-q.o[0])*.82,q.o[1]<p[1]?p[1]+(q.o[1]-p[1])*.2:p[1],p[2]-(p[2]-q.o[2])*.82];}}
  }
  return rd.pts.map(q=>q.p);
}

/* ---------- Zeichnen ---------- */
let HG=null;
function initHorseGeo(R){
  const m=f=>{const o=[];f(o);return R.mesh(o);}, W=[1,1,1];
  HG={ sph:m(o=>Geo.sphere(o,10,7,W)), seg:m(o=>Geo.cyl(o,1,.72,7,W)), cone:m(o=>Geo.cyl(o,1,0,8,W)),
    cyl:m(o=>Geo.cyl(o,1,1,10,W)), box:m(o=>Geo.box(o,-.5,-.5,-.5,.5,.5,.5,W)) };
}
function seg(R,mesh,a,b,r,col){
  const y=V.sub(b,a); let x=V.cross(y,Math.abs(y[1])>.9*V.len(y)?[0,0,1]:[0,1,0]); x=V.norm(x); const z=V.norm(V.cross(x,y));
  R.draw(mesh,M.basis(V.mul(x,r),y,V.mul(z,r),a),col);
}
const ball=(R,p,r,col)=>R.draw(HG.sph,M.trs(p,[r,r,r]),col);
function orient(R,mesh,p,x,y,z,s,col){R.draw(mesh,M.basis(V.mul(x,s[0]),V.mul(y,s[1]),V.mul(z,s[2]),p),col);}

function drawHorse(R,j,skinId,hatId){
  const sk=SKINS[skinId]||SKINS.braun, coat=hex(sk.coat), mane=hex(sk.mane), low=hex(sk.low), patch=sk.patch?hex(sk.patch):null;
  const hip=V.lerp(j[0],j[1],.5), sh=V.lerp(j[2],j[3],.5);
  const fwd=V.norm(V.sub(sh,hip));
  let side=V.norm(V.sub(V.add(j[0],j[2]),V.add(j[1],j[3])));
  side=V.norm(V.sub(side,V.mul(fwd,V.dot(side,fwd))));
  const up=V.norm(V.cross(fwd,side));
  const at=(p,f,u,s=0)=>[p[0]+fwd[0]*f+up[0]*u+side[0]*s,p[1]+fwd[1]*f+up[1]*u+side[1]*s,p[2]+fwd[2]*f+up[2]*u+side[2]*s];
  const mid=V.lerp(hip,sh,.5), len=V.len(V.sub(sh,hip));
  orient(R,HG.sph,at(mid,0,-.04),side,up,fwd,[.33,.36,len*.66],coat);
  orient(R,HG.sph,at(hip,.04,.03),side,up,fwd,[.37,.39,.42],coat);
  orient(R,HG.sph,at(sh,-.02,0),side,up,fwd,[.34,.39,.40],patch||coat);
  if(patch){orient(R,HG.sph,at(mid,-.1,.06),side,up,fwd,[.345,.27,.25],patch);}
  const neckA=at(sh,.04,.14);
  seg(R,HG.seg,neckA,j[4],.25,coat); ball(R,j[4],.19,coat);
  const hd=V.norm(V.sub(j[5],j[4])); let hu=V.norm(V.cross(hd,side)); const hs=V.norm(V.cross(hu,hd));
  seg(R,HG.seg,j[4],j[5],.19,coat); orient(R,HG.sph,j[5],hs,hu,hd,[.13,.13,.17],sk.patch?patch:low);
  for(const s of [-1,1]){
    const e=V.add(V.add(j[4],V.mul(hs,.11*s)),V.mul(hu,.12));
    seg(R,HG.cone,e,V.add(e,V.add(V.mul(hu,.24),V.mul(hs,.04*s))),.07,coat);
    ball(R,V.add(V.add(V.lerp(j[4],j[5],.35),V.mul(hs,.145*s)),V.mul(hu,.05)),.035,[.05,.04,.04]);
  }
  if(sk.horn){const b=V.add(V.lerp(j[4],j[5],.3),V.mul(hu,.15));seg(R,HG.cone,b,V.add(b,V.add(V.mul(hu,.42),V.mul(hd,.18))),.055,hex(0xffd34d));}
  for(let i=0;i<6;i++){const p=V.lerp(j[4],neckA,i/6);
    orient(R,HG.sph,V.add(p,V.mul(hu,.19-.01*i)),hs,hu,hd,[.065,.13,.15],sk.horn?hex([0xff77c8,0xffb347,0xfff06a,0x7de38b,0x6ab8ff,0xb98cff][i]):mane);}
  const root=at(hip,-.4,.22);
  seg(R,HG.seg,root,j[6],.14,mane); seg(R,HG.seg,j[7],j[6],.19,mane); ball(R,j[6],.16,mane);
  for(const [a,k,h] of [[0,8,9],[1,10,11],[2,12,13],[3,14,15]]){
    const top=V.lerp(j[a],a<2?hip:sh,.15);
    seg(R,HG.seg,top,j[k],.15,coat); ball(R,j[k],.1,sk.patch?low:coat); seg(R,HG.seg,j[k],j[h],.09,low);
    const d=V.norm(V.sub(j[h],j[k]));
    seg(R,HG.seg,V.add(j[h],V.mul(d,.07)),V.sub(j[h],V.mul(d,.07)),.12,[.1,.08,.07]);
  }
  /* Hut */
  if(hatId&&hatId!=='keiner'){
    const base=V.add(j[4],V.mul(hu,.17)), top=(h,back=0)=>V.add(base,V.add(V.mul(hu,h),V.mul(hd,-back)));
    if(hatId==='weihnacht'){seg(R,HG.cyl,top(-.03),top(.1),.24,[.97,.97,.97]);seg(R,HG.cone,top(.09),top(.55,.2),.21,hex(0xd9162e));ball(R,top(.53,.19),.09,[1,1,1]);}
    if(hatId==='party'){seg(R,HG.cone,top(0),top(.6),.2,hex(0x7b4dff));ball(R,top(.6),.07,hex(0xffd21f));}
    if(hatId==='zylinder'){seg(R,HG.cyl,top(0),top(.05),.29,hex(0x1c1c22));seg(R,HG.cyl,top(.04),top(.42),.19,hex(0x1c1c22));seg(R,HG.cyl,top(.06),top(.13),.197,hex(0xd9162e));}
    if(hatId==='krone'){const g=hex(0xffc62b);seg(R,HG.cyl,top(0),top(.13),.21,g);
      for(let i=0;i<6;i++){const a=i*1.047,o=V.add(V.mul(hs,Math.cos(a)*.17),V.mul(hd,Math.sin(a)*.17));seg(R,HG.cone,V.add(top(.12),o),V.add(top(.3),o),.06,g);}}
  }
}

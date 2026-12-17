'use strict';
/* Zufallsstrecke aus Modulen + Physik. Ohne DOM, damit in Node testbar. */
const WATER_Y=-3.2, RUN_SPEED=9, SLOW_SPEED=4.5, JUMP_V=8.6, GRAVITY=23, SIDE_SPEED=6.5;

function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}

/* Jedes Modul beginnt bei z und endet auf vollem Steg (Höhe 0). Rückgabe: neue z-Position */
const MODULES={
  staemme(w,z,r){ w.plat(-4,4,z,z+26); let side=r()<.5?-1:1;
    for(let i=0;i<3;i++){const full=r()<.3; w.log({x:full?0:side*1.7,z:z+6+i*7.5,half:full?3.9:2.3}); side=-side;} return z+26;},
  planken(w,z,r){ w.plat(-4,4,z,z+4); const off=1.7+r()*.5;
    for(const s of [-1,1])w.plat(s*off-.8,s*off+.8,z+5.8,z+18.5,0,'plank');
    w.path.push([off*(r()<.5?-1:1),z+4],[null,z+18]); w.plat(-4,4,z+20.3,z+25); w.path.push([0,z+22]); return z+25;},
  inseln(w,z,r){ let c=z; w.plat(-4,4,c,c+5); c+=5;
    for(let i=0;i<3;i++){c+=2.6+r()*.8; w.plat(-3.2,3.2,c,c+4.6); c+=4.6;} c+=2.8; w.plat(-4,4,c,c+4); return c+4;},
  zickzack(w,z,r){ let s=r()<.5?-1:1; w.plat(-4,4,z,z+4); let c=z+4;
    for(let i=0;i<3;i++){ w.plat(s*1.5-1.5,s*1.5+1.5,c+1.6,c+7.6,0,'plank'); w.path.push([s*1.3,c+1],[s*1.3,c+6]); c+=7.6; s=-s;}
    w.plat(-4,4,c+1.6,c+6); w.path.push([0,c+3]); return c+6;},
  treppen(w,z,r){ w.plat(-4,4,z,z+4); let c=z+4;
    for(const h of [.8,1.6,.8]){c+=1.8; w.plat(-3,3,c,c+7,h); c+=7;} c+=2.2; w.plat(-4,4,c,c+5); return c+5;},
  schieber(w,z,r){ w.plat(-4,4,z,z+28);
    for(let i=0;i<3;i++)w.log({x:0,z:z+7+i*7.5,half:1.9,slide:2.1,speed:1.3+r()*.6,phase:r()*6.28}); return z+28;},
  dreher(w,z,r){ w.plat(-4.5,4.5,z,z+24);
    for(const d of [7,17])w.log({x:0,z:z+d,half:3,spin:(r()<.5?-1:1)*(.7+r()*.3),phase:r()*3.14}); return z+24;},
  balken(w,z,r){ const x=(r()-.5)*3; w.plat(-4,4,z,z+5); w.path.push([x,z+4],[x,z+20]);
    w.plat(x-.95,x+.95,z+5,z+19,0,'plank'); w.log({x,z:z+12,half:1.1}); w.plat(-4,4,z+19,z+24); w.path.push([0,z+22]); return z+24;}
};

function buildWorld(seed){
  const r=rng(seed), w={seed,platforms:[],logs:[],path:[],checkpoints:[],modules:[]};
  w.plat=(x0,x1,z0,z1,y=0,kind='deck')=>w.platforms.push({x0,x1,z0,z1,y,kind});
  w.log=o=>w.logs.push(Object.assign({y:.36,r:.36,slide:0,spin:0,speed:0,phase:0},o));
  const names=Object.keys(MODULES); let bag=[];
  const next=()=>{if(!bag.length){bag=names.slice();for(let i=bag.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}}return bag.pop();};
  w.plat(-5,5,-10,10); let z=10;
  w.checkpoints.push({z:0,i:0});
  for(let s=0;s<3;s++){
    for(let m=0;m<3;m++){const n=next();w.modules.push({name:n,z});
      w.path.push([0,z+1]); z=MODULES[n](w,z,r);
      /* kurzer Übergang */ w.plat(-4,4,z,z+3); z+=3;}
    w.plat(-5,5,z,z+10);
    if(s<2)w.checkpoints.push({z:z+5,i:s+1}); else w.finish=z+5;
    z+=10;
  }
  w.end=z;
  return w;
}

function logPose(l,t){
  return {x:l.x+(l.slide?Math.sin(t*l.speed+l.phase)*l.slide:0), z:l.z, a:l.spin?t*l.spin+l.phase:0};
}
function groundAt(w,x,z,maxY,margin=.22){
  let best=null;
  for(const p of w.platforms) if(x>=p.x0-margin&&x<=p.x1+margin&&z>=p.z0-margin&&z<=p.z1+margin&&p.y<=maxY&&(best===null||p.y>best))best=p.y;
  return best;
}
function hitsLog(w,x,y,z,t){
  for(const l of w.logs){
    if(Math.abs(l.z-z)>l.half+1)continue;
    const p=logPose(l,t),dx=Math.cos(p.a),dz=Math.sin(p.a);
    const u=Math.max(-l.half,Math.min(l.half,(x-p.x)*dx+(z-p.z)*dz));
    if(Math.hypot(x-(p.x+dx*u),z-(p.z+dz*u))<l.r+.18 && y<l.y+l.r-.12 && y>l.y-1.4) return l;
  }
  return null;
}

function newRunner(x=0){return {x,y:0,z:-2,vx:0,vy:0,speed:0,grounded:true,coyote:0,buffer:0,cp:0,safe:0,fallen:0,finished:false};}

/* input: {steer:-1..1 (rechts positiv), slow:bool, jump:bool}. Rückgabe: null | 'jump' | 'trip' | 'splash' */
function stepRunner(w,p,input,dt,t){
  if(input.jump)p.buffer=.16; else p.buffer=Math.max(0,p.buffer-dt);
  p.coyote=p.grounded?.12:Math.max(0,p.coyote-dt);
  const target=p.finished?0:(input.slow?SLOW_SPEED:RUN_SPEED);
  p.speed+=(target-p.speed)*Math.min(1,dt*(p.finished?3:4));
  const vxT=-input.steer*SIDE_SPEED; /* Kamera blickt nach +z: rechts = -x */
  p.vx+=(vxT-p.vx)*Math.min(1,dt*(p.grounded?14:8));
  let ev=null;
  if(p.buffer>0&&p.coyote>0&&!p.finished){p.vy=JUMP_V;p.grounded=false;p.coyote=0;p.buffer=0;ev='jump';}
  p.vy-=GRAVITY*dt;
  p.x+=p.vx*dt; p.z+=p.speed*dt; const prevY=p.y; p.y+=p.vy*dt;
  const g=groundAt(w,p.x,p.z,prevY+.45);
  if(g!==null&&p.y<=g&&p.vy<=0){p.y=g;p.vy=0;p.grounded=true;}
  else p.grounded=false;
  if(groundAt(w,p.x,p.z,99,0)>p.y+.55&&g===null) return 'trip';
  if(p.y<-.9)return 'splash';
  if(hitsLog(w,p.x,p.y,p.z+.35,t))return 'trip';
  for(const c of w.checkpoints)if(c.i>p.cp&&p.z>=c.z){p.cp=c.i;ev='checkpoint';}
  if(!p.finished&&p.z>=w.finish){p.finished=true;ev='finish';}
  return ev;
}
/* Nach dem Sturz: Wasser -> letzter Checkpoint, Stamm -> kurz davor */
function respawn(w,p,kind){
  const cpz=w.checkpoints[p.cp].z;
  let z=cpz, x=0;
  if(kind==='trip'){
    for(let d=4.5;d<14;d+=.5){const zz=p.z-d;if(zz<=cpz)break;
      if(groundAt(w,0,zz,.1,0)!==null&&groundAt(w,0,zz+3,.1,0)!==null&&!w.logs.some(l=>l.z>zz-1.5&&l.z<zz+2.5)){z=zz;break;}}
  }
  Object.assign(p,{x,z,y:0,vx:0,vy:0,speed:0,grounded:true,fallen:0,buffer:0,coyote:0});
}
if(typeof module!=='undefined')module.exports={buildWorld,newRunner,stepRunner,respawn,groundAt,logPose,MODULES,RUN_SPEED};

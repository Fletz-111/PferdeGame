'use strict';
/* Rennen, Kamera, Steuerung */
const canvas=document.getElementById('gl');
const R=createRenderer(canvas);
if(R){initHorseGeo(R);initLogGeo(R);}
const SEND_EVERY=.2, START_X=[2.4,.8,-.8,-2.4];
let world=null, chunks=[], race=null;

function loadWorld(seed){for(const c of chunks)c.mesh.free();world=buildWorld(seed);chunks=buildScenery(R,world);}

/* ---- Eingabe ---- */
const input={steer:0,slow:false,jump:false}, keys={};
const pad=document.getElementById('pad'), knob=document.getElementById('knob'), jumpBtn=document.getElementById('jump');
let drag=null;
const hud=document.getElementById('hud');
hud.addEventListener('pointerdown',e=>{if(e.target.closest('button')||drag)return;e.preventDefault();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};pad.style.left=e.clientX+'px';pad.style.top=e.clientY+'px';pad.classList.add('on');knob.style.transform='';});
addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const R0=55;
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.abs(dx)>R0){drag.x+=dx-Math.sign(dx)*R0;dx=Math.sign(dx)*R0;pad.style.left=drag.x+'px';}
  input.steer=dx/R0;input.slow=dy>45;knob.style.transform=`translate(${dx}px,${Math.max(-R0,Math.min(R0,dy))}px)`;});
const endDrag=e=>{if(drag&&e.pointerId===drag.id){drag=null;input.steer=0;input.slow=false;pad.classList.remove('on');}};
addEventListener('pointerup',endDrag);addEventListener('pointercancel',endDrag);
jumpBtn.addEventListener('pointerdown',e=>{e.preventDefault();input.jump=true;});
addEventListener('keydown',e=>{if(!race||e.target.tagName==='INPUT')return;keys[e.code]=true;if((e.code==='Space'||e.code==='ArrowUp'||e.code==='KeyW')&&!e.repeat){input.jump=true;e.preventDefault();}});
addEventListener('keyup',e=>keys[e.code]=false);
document.addEventListener('gesturestart',e=>e.preventDefault());

/* ---- Rennen ----
   opts: {seed, players:[{id,name,skin,hat}], me, channel|null, onEnd(result)} */
function startRace(opts){
  loadWorld(opts.seed);
  const list=opts.players.slice().sort((a,b)=>a.id<b.id?-1:1);
  const myIdx=list.findIndex(p=>p.id===opts.me), me=list[myIdx];
  const offset=list.length===1?.5:0;
  race={opts,ch:opts.channel,me,t:0,phase:'wait',wait:0,sendT:0,finishTime:null,firstFinish:null,done:false,endIn:null,
    p:newRunner(list.length===1?0:START_X[myIdx]),stride:0,rag:null,down:0,downKind:null,prevGround:true,
    cam:null,ready:new Set([me.id]),others:new Map(),host:list[0].id===me.id};
  list.forEach((pl,i)=>{if(pl.id!==me.id)race.others.set(pl.id,{info:pl,buf:[],x:START_X[i],y:0,z:-2,vy:0,speed:0,grounded:true,stride:i,rag:null,time:null,left:false,seen:false});});
  const ch=race.ch;
  if(ch){
    const r=race;
    ch.on('msg',(type,d)=>{if(race!==r)return;const o=r.others.get(d&&d.id);if(!o&&type!=='go')return;
      if(type==='ready'){r.ready.add(d.id);if(r.host&&r.phase!=='wait')ch.send('go',{id:me.id});}
      else if(type==='go'){if(r.phase==='wait'){r.phase='count';r.t=-3;}}
      else if(type==='s'){o.buf.push({at:performance.now(),s:d.s});if(o.buf.length>4)o.buf.shift();}
      else if(type==='fall'){o.rag=makeRagdoll(o.joints||poseRun(o.x,o.y,o.z,0,o.speed,0,true,0),d.v);o.downT=0;}
      else if(type==='finish'){o.time=d.t;if(r.firstFinish===null)r.firstFinish=r.t;}});
    ch.on('presence',l=>{const ids=new Set(l.map(m=>m.id));for(const[id,o]of r.others){if(ids.has(id)){o.seen=true;o.left=false;}else if(o.seen)o.left=true;}});
    ch.track({id:me.id});
  } else {race.phase='count';race.t=-3;}
  hud.hidden=false;document.getElementById('banner').textContent='';
  document.getElementById('dots').innerHTML=world.checkpoints.filter(c=>c.i).map(c=>`<i class="cp" style="left:${c.z/world.finish*100}%"></i>`).join('')
    +list.map(pl=>`<b data-id="${pl.id}" class="${pl.id===me.id?'me':''}" style="background:#${(SKINS[pl.skin]||SKINS.braun).coat.toString(16).padStart(6,'0')}"></b>`).join('');
}
function stopRace(){if(!race)return;if(race.ch)race.ch.leave();race=null;hud.hidden=true;drag=null;pad.classList.remove('on');input.steer=0;input.slow=input.jump=false;}

function banner(text,ms){const b=document.getElementById('banner');b.textContent=text;b.dataset.until=ms?performance.now()+ms:'';}

function placeOf(){return 1+[...race.others.values()].filter(o=>o.time!==null&&(race.finishTime===null||o.time<race.finishTime)).length;}

function updateRace(dt){
  const r=race,p=r.p,ch=r.ch;
  r.sendT+=dt;
  if(r.phase==='wait'){
    r.wait+=dt;banner('Warte auf Mitspieler …');
    if(r.sendT>.5){r.sendT=0;ch.send('ready',{id:r.me.id});
      if(r.host&&([...r.others.keys()].every(id=>r.ready.has(id))||r.wait>8)){ch.send('go',{id:r.me.id});r.phase='count';r.t=-3;}}
    if(r.wait>12){r.phase='count';r.t=-3;}
    return;
  }
  const before=r.t;r.t+=dt;
  if(r.t<0){banner(String(Math.ceil(-r.t)));input.jump=false;return;}
  if(before<0){banner('Los!',700);r.phase='run';r.sendT=0;}
  const kx=((keys.ArrowRight||keys.KeyD)?1:0)-((keys.ArrowLeft||keys.KeyA)?1:0);
  const inp={steer:kx||input.steer,slow:input.slow||keys.ArrowDown||keys.KeyS,jump:input.jump};input.jump=false;
  if(r.rag){
    r.down+=dt;
    if(r.down>1.7){respawn(world,p,r.downKind);r.rag=null;r.cam=null;}
  } else {
    let left=dt;let first=true;
    while(left>1e-4){const h=Math.min(left,1/60);left-=h;
      const ev=stepRunner(world,p,{steer:inp.steer,slow:inp.slow,jump:first&&inp.jump},h,r.t-left);first=false;
      if(ev==='checkpoint')banner('Checkpoint!',1300);
      if(ev==='finish'){r.finishTime=r.t;if(r.firstFinish===null)r.firstFinish=r.t;ch&&ch.send('finish',{id:r.me.id,t:r.t});banner('Ziel!',2000);}
      if((ev==='trip'||ev==='splash')&&!p.finished){
        const v=ev==='trip'?[p.vx*.5,3,p.speed*.55]:[p.vx*.6,p.vy*.4,p.speed*.6];
        r.rag=makeRagdoll(r.joints||poseRun(p.x,p.y,p.z,r.stride,p.speed,0,true,0),v);r.down=0;r.downKind=ev;
        ch&&ch.send('fall',{id:r.me.id,v});if(navigator.vibrate)navigator.vibrate(80);break;}
    }
    r.stride+=dt*p.speed*1.45;
  }
  if(ch&&r.sendT>=SEND_EVERY){r.sendT=0;const n=v=>Math.round(v*100)/100;
    ch.send('s',{id:r.me.id,s:[n(p.x),n(p.y),n(p.z),n(p.vy),n(p.speed),p.grounded?1:0,r.rag?1:0]});}
  for(const o of r.others.values()){
    const last=o.buf[o.buf.length-1];
    if(last){const[x,y,z,vy,speed,g,down]=last.s,age=Math.min(.3,(performance.now()-last.at)/1000),k=Math.min(1,dt*10);
      const tz=z+(down?0:speed*age);
      o.x+=(x-o.x)*k;o.y+=(y-o.y)*k;o.z=Math.abs(tz-o.z)>8?tz:o.z+speed*dt*(down?0:1)+(tz-o.z-(down?0:speed*dt))*k;
      o.vy=vy;o.speed=speed;o.grounded=!!g;if(o.rag){o.downT+=dt;if(!down&&o.downT>.5)o.rag=null;}}
    o.stride+=dt*o.speed*1.45;
  }
  /* Ende: alle im Ziel, oder 30 s nach dem Ersten */
  if(!r.done){
    const open=[...r.others.values()].filter(o=>!o.left&&o.time===null).length;
    if((r.finishTime!==null&&(open===0||r.t-r.finishTime>4))||(r.firstFinish!==null&&r.t-r.firstFinish>30)){
      if(r.endIn===null)r.endIn=1.5;}
    if(r.endIn!==null&&(r.endIn-=dt)<=0){r.done=true;
      const rows=[{name:r.me.name,time:r.finishTime,me:true},...[...r.others.values()].map(o=>({name:o.info.name,time:o.time}))]
        .sort((a,b)=>(a.time??1e9)-(b.time??1e9));
      r.opts.onEnd({place:r.finishTime===null?null:placeOf(),rows,solo:!ch});}
  }
}

function drawRace(dt,now){
  const r=race,p=r.p;
  const joints=r.rag?stepRagdoll(world,r.rag,dt):poseRun(p.x,p.y,p.z,r.stride,p.speed,p.vy,p.grounded,p.vx*.035);
  r.joints=joints;
  drawHorse(R,joints,r.me.skin,r.me.hat);
  for(const o of r.others.values()){
    if(o.left)continue;
    const j=o.rag?stepRagdoll(world,o.rag,dt):poseRun(o.x,o.y,o.z,o.stride,o.speed,o.vy,o.grounded,0);
    o.joints=j;drawHorse(R,j,o.info.skin,o.info.hat);
  }
  const f=r.rag?V.lerp(joints[0],joints[2],.5):[p.x,p.y+1,p.z];
  const want={c:[f[0]*.75,Math.max(f[1],0)+4.1,f[2]-7.2],t:[f[0]*.9,Math.max(f[1],-1.5)-.2,f[2]+3.5]};
  if(!r.cam)r.cam=want;else{const k=Math.min(1,dt*(r.rag?4:12));r.cam={c:V.lerp(r.cam.c,want.c,k),t:V.lerp(r.cam.t,want.t,k)};
    r.cam.c[2]=want.c[2]+(r.cam.c[2]-want.c[2])*.3;}
  drawWorld(p.z,r.t>0?r.t:0);
  R.render(r.cam.c,r.cam.t,WATER_Y,now);
  /* HUD */
  const b=document.getElementById('banner');if(b.dataset.until&&now*1000>+b.dataset.until){b.textContent='';b.dataset.until='';}
  const zs=[[r.me.id,p.z],...[...r.others].map(([id,o])=>[id,o.z])];
  for(const[id,z]of zs){const d=document.querySelector(`#dots b[data-id="${id}"]`);if(d)d.style.left=Math.max(0,Math.min(100,z/world.finish*100))+'%';}
  const place=r.finishTime!==null?placeOf():1+[...r.others.values()].filter(o=>!o.left&&(o.time!==null||o.z>p.z)).length;
  document.getElementById('place').textContent=r.others.size?place+'.':'';
  document.getElementById('time').textContent=Math.max(0,r.finishTime??r.t).toFixed(1)+' s';
}
function drawWorld(z,t){
  for(const c of chunks)if(c.z1>z-45&&c.z0<z+110)R.draw(c.mesh,M.ident);
  for(const l of world.logs)if(l.z>z-25&&l.z<z+90)drawLog(R,l,t);
}

/* ---- Menü-Vorschau: eigenes Pferd auf dem Steg ---- */
const preview={skin:'braun',hat:'keiner'};
function drawMenu(now){
  if(!world)loadWorld(1);
  const wide=canvas.clientWidth>canvas.clientHeight*1.05, a=now*.5+2.4;
  drawHorse(R,poseRun(0,0,0,0,0,0,true,a),preview.skin,preview.hat);
  drawWorld(0,now);
  if(wide)R.render([2.2,2.9,-6.2],[2.2,1.1,0],WATER_Y,now);
  else {const asp=canvas.clientWidth/Math.max(1,canvas.clientHeight),d=Math.max(8.5,4.6/asp);R.render([0,d*.42+1,-d],[0,3.3,0],WATER_Y,now);}
}

let lastT=performance.now();
function frame(ms){
  const dt=Math.min(.05,Math.max(0,(ms-lastT)/1000));lastT=ms;
  if(R){if(race){updateRace(dt);if(race)drawRace(dt,ms/1000);}else drawMenu(ms/1000);}
  requestAnimationFrame(frame);
}

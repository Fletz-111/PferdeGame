'use strict';
/* Gleiches Gelände in jeder Runde (fester Seed), Stege je nach Strecke */
function buildScenery(R,w){
  const chunks=[], CH=40, get=z=>{const i=Math.floor((z+60)/CH);return (chunks[i]||(chunks[i]={o:[],z0:i*CH-60,z1:i*CH-20}));};
  const wood=[0x9a6248,0xa56c50,0x93593f].map(hex), plankC=[0xb4764f,0xa96c47].map(hex), edge=hex(0xd9ab72), post=hex(0x5e332c), snow=hex(0xf3f6fa);
  for(const p of w.platforms){
    let n=0; const cols=p.kind==='plank'?plankC:wood;
    for(let z=p.z0;z<p.z1-.01;z+=1.1,n++){const z1=Math.min(p.z1,z+1.1);Geo.box(get(z).o,p.x0,p.y-.28,z,p.x1,p.y,z1,cols[n%cols.length]);}
    for(let z=p.z0;z<p.z1-.01;z+=8){const z1=Math.min(p.z1,z+8),o=get(z).o;
      Geo.box(o,p.x0-.1,p.y-.32,z,p.x0+.08,p.y+.02,z1,edge);Geo.box(o,p.x1-.08,p.y-.32,z,p.x1+.1,p.y+.02,z1,edge);}
    const o=get(p.z0).o;
    Geo.box(o,p.x0,p.y-.34,p.z0-.06,p.x1,p.y+.02,p.z0+.1,edge);Geo.box(o,p.x0,p.y-.34,p.z1-.1,p.x1,p.y+.02,p.z1+.06,edge);
    for(let z=p.z0+.4;z<p.z1;z+=4.5)for(const x of [p.x0+.25,p.x1-.25]){
      Geo.cyl(get(z).o,.19,.19,7,post,[x,WATER_Y-1,z],p.y-WATER_Y+.75);}
  }
  const r=rng(4242), rocks=[0x8d949c,0x7d858f,0xa2a8ae].map(hex), pine=[0x2f6b55,0x3b7a5f,0x275a4a].map(hex);
  for(let z=-55;z<w.end+110;z+=3.4){
    const o=get(z).o;
    for(const s of [-1,1]){
      const bx=13+Math.sin(z*.07+s)*2.5;
      /* Ufer mit Schnee */
      const x0=s*bx,x1=s*60, nx=s*(13+Math.sin((z+3.4)*.07+s)*2.5);
      const a=[x0,WATER_Y-.5,z],b=[nx,WATER_Y-.5,z+3.4],c=[nx+s*3,WATER_Y+2.2,z+3.4],d=[x0+s*3,WATER_Y+2.2,z];
      const e=[x1,WATER_Y+5,z],f=[x1,WATER_Y+5,z+3.4], bank=hex(0xc7d0d8);
      if(s>0){Geo.quad(o,a,b,c,d,bank);Geo.quad(o,d,c,f,e,snow);}else{Geo.quad(o,d,c,b,a,bank);Geo.quad(o,e,f,c,d,snow);}
      if(r()<.8){const tx=s*(bx+4+r()*9),ty=WATER_Y+2+r()*.8,tz=z+r()*3,k=.8+r()*.9,col=pine[(r()*3)|0];
        Geo.cyl(o,.22*k,.2*k,6,post,[tx,ty,tz],1*k);
        for(let i=0;i<4;i++){const rr=(1.6-i*.3)*k;Geo.cyl(o,rr,0,7,col,[tx,ty+(.7+i*.8)*k,tz],1.4*k);Geo.cyl(o,rr*.62,0,7,snow,[tx,ty+(1.26+i*.8)*k,tz],.86*k);}}
      for(let i=0;i<2;i++)if(r()<.6){const rx=s*(6.5+r()*(bx-6)),k=.35+r()*1.1;Geo.sphere(o,7,5,rocks[(r()*3)|0],[rx,WATER_Y+.05,z+r()*3],[k,k*.6,k*.9]);}
    }
  }
  /* Wasserräder */
  for(let z=30;z<w.end;z+=85){const o=get(z).o,s=((z/85)|0)%2?1:-1,x=s*9.5,rad=3.4;
    for(let i=0;i<12;i++){const a=i*.5236,b=a+.5236,P=(an,rr,dx)=>[x+dx,WATER_Y+2.4+Math.sin(an)*rr,z+Math.cos(an)*rr];
      for(const dx of [-.6,.6]){Geo.quad(o,P(a,rad,dx),P(b,rad,dx),P(b,rad-.35,dx),P(a,rad-.35,dx),post);Geo.quad(o,P(a,rad-.35,dx),P(b,rad-.35,dx),P(b,rad,dx),P(a,rad,dx),post);
        Geo.quad(o,P(a,.2,dx),P(a,rad-.2,dx),P(a+.07,rad-.2,dx),P(a+.07,.2,dx),wood[0]);Geo.quad(o,P(a+.07,.2,dx),P(a+.07,rad-.2,dx),P(a,rad-.2,dx),P(a,.2,dx),wood[0]);}
      Geo.quad(o,P(a,rad,-.7),P(a,rad,.7),P(a,rad-.6,.7),P(a,rad-.6,-.7),wood[1]);Geo.quad(o,P(a,rad-.6,-.7),P(a,rad-.6,.7),P(a,rad,.7),P(a,rad,-.7),wood[1]);}
    Geo.box(o,x-.9,WATER_Y+2.2,z-.2,x+.9,WATER_Y+2.6,z+.2,post);
  }
  /* Tore */
  const gate=(z,col,finish)=>{const o=get(z).o;
    for(const x of [-4.8,4.8])Geo.cyl(o,.25,.25,8,post,[x,-.3,z],4.2);
    if(finish){for(let i=0;i<16;i++)for(let k=0;k<2;k++)Geo.box(o,-4.8+i*.6,3.2+k*.45,z-.08,-4.2+i*.6,3.65+k*.45,z+.08,(i+k)%2?[.1,.1,.12]:[.97,.97,.97]);}
    else Geo.box(o,-4.8,3.4,z-.1,4.8,4,z+.1,col);
    Geo.box(o,-4.8,.005,z-.25,4.8,.03,z+.25,col);};
  for(const c of w.checkpoints)if(c.i)gate(c.z,hex(0xffc62b));
  gate(w.finish,[.95,.95,.95],true);
  return chunks.filter(Boolean).map(c=>({mesh:R.mesh(c.o),z0:c.z0,z1:c.z1}));
}
let LOG_MESH=null;
function initLogGeo(R){
  const o=[],red=hex(0xc92f34),band=hex(0xf0d29a),dark=hex(0x6a2b22);
  const part=(a,b,r,c)=>Geo.cyl(o,r,r,10,c,[0,a,0],b-a);
  part(-.5,.5,1,red);for(const y of [-.43,.37])part(y,y+.06,1.04,band);for(const y of [-.515,.48])part(y,y+.035,1.08,dark);
  LOG_MESH=R.mesh(o);
}
function drawLog(R,l,t){
  const p=logPose(l,t),d=[Math.cos(p.a),0,Math.sin(p.a)];
  let roll=[-d[2],0,d[0]];
  R.draw(LOG_MESH,M.basis(V.mul(roll,l.r),V.mul(d,l.half*2),[0,-l.r,0],[p.x,l.y,p.z]));
  if(l.spin){R.draw(HG.cyl,M.trs([p.x,0,p.z],[.3,.9,.3]),hex(0x5e332c));}
}

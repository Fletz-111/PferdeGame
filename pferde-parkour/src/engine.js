'use strict';
/* Mini-WebGL2-Engine: Vektoren, Matrizen, Meshes, Schatten, Wasser */
const V = {
  add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s], dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  len:a=>Math.hypot(a[0],a[1],a[2]), norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];},
  lerp:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
};
const M = {
  persp(fov,asp,n,f){const t=1/Math.tan(fov/2);return [t/asp,0,0,0, 0,t,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0];},
  ortho(r,n,f){return [1/r,0,0,0, 0,1/r,0,0, 0,0,-2/(f-n),0, 0,0,-(f+n)/(f-n),1];},
  look(e,c,up){const z=V.norm(V.sub(e,c)),x=V.norm(V.cross(up||[0,1,0],z)),y=V.cross(z,x);
    return [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -V.dot(x,e),-V.dot(y,e),-V.dot(z,e),1];},
  mul(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;},
  /* Basisvektoren (schon skaliert) + Position */
  basis(x,y,z,p){return [x[0],x[1],x[2],0, y[0],y[1],y[2],0, z[0],z[1],z[2],0, p[0],p[1],p[2],1];},
  trs(p,s,ry){const c=Math.cos(ry||0),n=Math.sin(ry||0);return [c*s[0],0,-n*s[0],0, 0,s[1],0,0, n*s[2],0,c*s[2],0, p[0],p[1],p[2],1];},
  ident:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
};
const hex = h => [(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];

/* ---------- Geometrie (flach schattiert) ---------- */
const Geo = {
  tri(o,a,b,c,col){const n=V.norm(V.cross(V.sub(b,a),V.sub(c,a)));for(const p of [a,b,c])o.push(p[0],p[1],p[2],n[0],n[1],n[2],col[0],col[1],col[2]);},
  quad(o,a,b,c,d,col){Geo.tri(o,a,b,c,col);Geo.tri(o,a,c,d,col);},
  box(o,x0,y0,z0,x1,y1,z1,col){
    const q=Geo.quad;
    q(o,[x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],col); q(o,[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],col);
    q(o,[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],col); q(o,[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1],col);
    q(o,[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[x1,y0,z0],col); q(o,[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],col);
  },
  /* Kegelstumpf entlang Y von 0..1 */
  cyl(o,r0,r1,seg,col,p=[0,0,0],h=1){
    for(let i=0;i<seg;i++){const a=i/seg*6.28318,b=(i+1)/seg*6.28318;
      const P=(an,r,y)=>[p[0]+Math.cos(an)*r,p[1]+y,p[2]+Math.sin(an)*r];
      Geo.quad(o,P(a,r0,0),P(a,r1,h),P(b,r1,h),P(b,r0,0),col);
      if(r1>0)Geo.tri(o,[p[0],p[1]+h,p[2]],P(b,r1,h),P(a,r1,h),col);
      if(r0>0)Geo.tri(o,[p[0],p[1],p[2]],P(a,r0,0),P(b,r0,0),col);}
  },
  sphere(o,seg,rings,col,p=[0,0,0],s=[1,1,1]){
    const P=(i,j)=>{const a=i/seg*6.28318,b=j/rings*3.14159;return [p[0]+Math.sin(b)*Math.cos(a)*s[0],p[1]-Math.cos(b)*s[1],p[2]+Math.sin(b)*Math.sin(a)*s[2]];};
    for(let i=0;i<seg;i++)for(let j=0;j<rings;j++){
      if(j>0)Geo.tri(o,P(i,j),P(i+1,j+1),P(i+1,j),col);
      if(j<rings-1)Geo.tri(o,P(i,j),P(i,j+1),P(i+1,j+1),col);}
  }
};

/* ---------- Renderer ---------- */
function createRenderer(canvas){
  const gl=canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance'});
  if(!gl)return null;
  const prog=(vs,fs)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,'#version 300 es\nprecision highp float;\n'+s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h);}
    gl.linkProgram(p);const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const nm=gl.getActiveUniform(p,i).name;u[nm]=gl.getUniformLocation(p,nm);}return {p,u};};
  const main=prog(`layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;
    uniform mat4 uVP,uM,uL;out vec3 vN,vC,vW;out vec4 vS;
    void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;mat3 m=mat3(uM);
    vN=normalize(m*(aN/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));vC=aC;vS=uL*w;gl_Position=uVP*w;}`,
  `in vec3 vN,vC,vW;in vec4 vS;uniform vec3 uTint,uCam,uSun,uFog;uniform highp sampler2DShadow uSh;uniform float uShadow;out vec4 o;
    void main(){vec3 n=normalize(vN);float d=max(dot(n,uSun),0.);
    vec3 s=vS.xyz/vS.w*.5+.5;float sh=1.;
    if(uShadow>0.&&s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.){sh=0.;float t=1./1536.;
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)sh+=texture(uSh,vec3(s.xy+vec2(x,y)*t,s.z-.0025));sh/=9.;}
    vec3 c=vC*uTint;vec3 l=vec3(.56,.58,.66)+.12*n.y+vec3(.50,.45,.36)*d*sh - (1.-sh)*.10;
    c*=l;float f=clamp((distance(vW,uCam)-35.)/85.,0.,1.);o=vec4(mix(c,uFog,f),1.);}`);
  const depth=prog(`layout(location=0) in vec3 aP;uniform mat4 uL,uM;void main(){gl_Position=uL*uM*vec4(aP,1.);}`,`void main(){}`);
  const water=prog(`layout(location=0) in vec3 aP;uniform mat4 uVP;uniform vec3 uOff;out vec3 vW;void main(){vW=aP+uOff;gl_Position=uVP*vec4(vW,1.);}`,
  `in vec3 vW;uniform float uT;uniform vec3 uCam,uFog;out vec4 o;
    void main(){vec2 p=vW.xz;
    float a=sin(p.x*1.3+sin(p.y*.7+uT)*1.6+uT*1.4)*sin(p.y*1.1+sin(p.x*.9-uT*.8)*1.5);
    float b=sin(p.x*.23+p.y*.31+uT*.5);
    vec3 c=mix(vec3(.19,.55,.60),vec3(.33,.72,.74),.5+.5*b);c+=vec3(.35)*smoothstep(.72,.95,a);
    float f=clamp((distance(vW,uCam)-35.)/85.,0.,1.);o=vec4(mix(c,uFog,f),1.);}`);

  const SH=1536, tex=gl.createTexture(), fb=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SH,SH,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const[k,v]of[['MIN_FILTER','LINEAR'],['MAG_FILTER','LINEAR'],['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE'],['COMPARE_MODE','COMPARE_REF_TO_TEXTURE']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+k],gl[v]);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);

  const mesh=data=>{const vao=gl.createVertexArray();gl.bindVertexArray(vao);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);}gl.bindVertexArray(null);
    return {vao,n:data.length/9,free(){gl.deleteBuffer(b);gl.deleteVertexArray(vao);}};};
  const wq=[];Geo.quad(wq,[-160,0,-160],[-160,0,160],[160,0,160],[160,0,-160],[1,1,1]);const waterMesh=mesh(wq);
  const FOG=[.80,.85,.88], SUN=V.norm([.35,.85,-.30]);
  let list=[];
  return {
    gl,mesh,
    draw(m,model,tint,noShadow){list.push([m,model,tint||[1,1,1],noShadow]);},
    render(cam,target,waterY,t){
      const dpr=Math.min(window.devicePixelRatio||1,1.75),w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const asp=w/Math.max(h,1);
      const vp=M.mul(M.persp((asp<1?66:54)*Math.PI/180,asp,.3,200),M.look(cam,target));
      const L=M.mul(M.ortho(24,1,90),M.look(V.add(target,V.mul(SUN,40)),target));
      gl.enable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,SH,SH);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(depth.p);gl.uniformMatrix4fv(depth.u.uL,false,L);
      for(const[m,mm,,ns]of list){if(ns)continue;gl.uniformMatrix4fv(depth.u.uM,false,mm);gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,m.n);}
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.clearColor(...FOG,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(main.p);gl.uniformMatrix4fv(main.u.uVP,false,vp);gl.uniformMatrix4fv(main.u.uL,false,L);
      gl.uniform3fv(main.u.uCam,cam);gl.uniform3fv(main.u.uSun,SUN);gl.uniform3fv(main.u.uFog,FOG);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(main.u.uSh,0);gl.uniform1f(main.u.uShadow,1);
      for(const[m,mm,c]of list){gl.uniformMatrix4fv(main.u.uM,false,mm);gl.uniform3fv(main.u.uTint,c);gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,m.n);}
      if(waterY!==null){gl.useProgram(water.p);gl.uniformMatrix4fv(water.u.uVP,false,vp);gl.uniform3f(water.u.uOff,0,waterY,target[2]);
        gl.uniform1f(water.u.uT,t);gl.uniform3fv(water.u.uCam,cam);gl.uniform3fv(water.u.uFog,FOG);gl.bindVertexArray(waterMesh.vao);gl.drawArrays(gl.TRIANGLES,0,waterMesh.n);}
      list=[];
    }
  };
}

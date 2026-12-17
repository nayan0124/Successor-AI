// A deformable torus knot. The same 3D positions drive both renderers.
(function(){
'use strict';
const TAU = 2*Math.PI, {cos,sin,pow,sqrt}=Math;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function makeCloud() {
  let seed=8232;
  const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  const out=[];
  function path(t) {
    const r=1.64+.66*cos(3*t+.43);
    return [r*cos(2*t),r*sin(2*t),.96*sin(3*t+.43)];
  }
  let unit=([x,y,z])=>{const h=Math.hypot(x,y,z);return [x/h,y/h,z/h]};
  for(let k=0;k<208;k++){
    const w=rand()*TAU, thread=k%4!==0, dust=k%6===0;
    const size=dust ? .6+rand()*1.35 : thread?.67+rand()*.86:1.28+rand()*1.42;
    const radius=(dust?.75+rand()*.95:.39+rand()*.34);
    const count=dust?230:thread?650:144;
    const phase=rand(),skip=k%14===0;
    for(let j=0;j<count;j++) {
      const t=TAU*(j+phase)/count;
      const p=path(t),q=path(t+.001),d=unit(q.map((x,i)=>x-p[i]));
      const a=unit([-d[1],d[0],0]),b=[-a[1]*d[2],a[0]*d[2],d[0]*a[1]-d[1]*a[0]];
      const ang=w+2*t+.41*cos(t*3+w);
      const scatter=dust?.32:thread?.005:.045;
      const u=radius*(.84+.24*sin(4*t+w)+.09*sin(t*9))*cos(ang);
      const v=(.56+.3*cos(3*t))*radius*sin(ang);
      const point=p.map((x,i)=>x+u*a[i]+v*b[i]+(rand()-.5)*scatter);
      out.push(...point,t, size*(.75+rand()*.58)*(skip?1.4:1), w, (dust?.22:thread?.57:.86)*(.5+rand()*.62),rand());
    }
  }
  return new Float32Array(out);
}
const vs=''+
'attribute vec4 pos;attribute vec4 style;'+
'uniform vec4 params;uniform vec4 cam;uniform vec2 view;varying vec4 tint;'+
'void main(){'+
'float t=params.x, burst=params.y, px=params.z, zoom=params.w;'+
'float u=pos.w, w=style.y, seed=style.w;'+
'vec3 p=pos.xyz;'+
'float ripple=.045*sin(4.*u-1.2*t+w)+.048*cos(3.*u+.62*t)+.026*sin(2.*u+t);'+
'p=p*(1.+ripple)+vec3(.04*sin(t+u*3.),.04*cos(t+u*2.),.07*cos(t+u+w));'+
'float spray=burst*(.22+1.32*seed*seed);'+
'p+=spray*vec3(sin(u*33.+seed*61.),cos(71.*seed+u*6.),cos(seed*65.));'+
'p.xy=mat2(cam.x,cam.y,-cam.y,cam.x)*p.xy;'+
'p.yz=mat2(cam.z,cam.w,-cam.w,cam.z)*p.yz;'+
'float tilt=.14*sin(t*.35)+.09; p.xz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p.xz;'+
'float depth=7./(7.-p.z);'+
'gl_Position=vec4(p.xy*view*zoom*depth,0.,1.);'+
'float pulse=pow(max(0.,cos(3.*u-t*1.56+w*.06)),16.);'+
'float glow=.53+.34*sin(2.*u+.6*t+w*.28)+.48*pulse;'+
'float warm=smoothstep(-.65,.7,-.43*p.y+.24*p.x+.44*sin(3.*u-.35*t));'+
'vec3 cool=mix(vec3(.19,.11,.68),vec3(.71,.58,1.),glow);'+
'vec3 fire=mix(vec3(.78,.16,.11),vec3(1.,.64,.39),glow);'+
'vec3 col=mix(cool,fire,warm);col=mix(col,vec3(1.,.4,.18),burst*.37);'+
'float sparkle=step(.968,seed)*pow(max(0.,sin(seed*91.+t*2.5)),4.);'+
'float lum=style.z*(.45+glow*.8+.3*pulse)*depth*depth;'+
'tint=vec4(col+sparkle*.48,clamp(lum,.045,1.));'+
'gl_PointSize=max(1.,px*depth*(style.x+sparkle*3.+.42*pulse));'+
'}';
const fs='precision mediump float;varying vec4 tint;void main(){float r=length(gl_PointCoord-.5)*2.; float a=1.-smoothstep(.12,1.,r);gl_FragColor=vec4(tint.rgb*a*tint.a,a*tint.a);}';
function webgl(canvas,cloud){
  const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,powerPreference:'low-power'});
  if(!gl) return null;
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buf=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,cloud,gl.STATIC_DRAW);
  for(const [i,key] of ['pos','style'].entries()){
    const loc=gl.getAttribLocation(program,key);
    gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,32,i*16);
  }
  const [params,cam,view]=['params','cam','view'].map(k=>gl.getUniformLocation(program,k));
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  gl.clearColor(0,0,0,0);
  return (t,b,ax,ay,scale,px,quality)=>{
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(cam,cos(ax),sin(ax),cos(ay),sin(ay));
    gl.uniform4f(params,t,b,px*Math.min(1.35,1/sqrt(quality)),scale);
    gl.uniform2f(view,1,canvas.width/canvas.height);
    gl.drawArrays(gl.POINTS,0,Math.floor(cloud.length/8*quality));
  };
}
function software(canvas,cloud) {
  const ctx=canvas.getContext('2d');
  const colors=['#6856ff','#9677ff','#c7b0ff','#ddd5ff','#ea98cb','#ff8177','#ffaf84','#ffe1c0'];
  return (t,b,ax,ay,scale,px,quality)=>{
    const width=canvas.width,height=canvas.height;
    ctx.clearRect(0,0,width,height);
    ctx.globalCompositeOperation='lighter';
    const ca=cos(ax),sa=sin(ax),cb=cos(ay),sb=sin(ay);
    const tilt=.14*sin(t*.35)+.09,ct=cos(tilt),st=sin(tilt);
    const stride=quality>.75?2:quality>.5?3:5;
    for(let i=0;i<cloud.length;i+=8*stride){
      const u=cloud[i+3],k=cloud[i+5],seed=cloud[i+7];
      const ripple=1+.045*sin(4*u-1.2*t+k)+.048*cos(3*u+.62*t)+.026*sin(2*u+t);
      const spray=b*(.22+1.32*seed*seed);
      const x=cloud[i]*ripple+spray*sin(u*33+seed*61),y=cloud[i+1]*ripple+spray*cos(71*seed+u*6),z=cloud[i+2]+spray*cos(seed*65);
      const xx=x*ca-y*sa,yy=x*sa+y*ca,Y=yy*cb-z*sb,zz=yy*sb+z*cb;
      const X=xx*ct-zz*st,Z=xx*st+zz*ct,depth=7/(7-Z);
      const pulse=pow(Math.max(0,cos(3*u-t*1.56+k*.06)),16);
      const glow=.53+.34*sin(2*u+.6*t+k*.28)+.48*pulse;
      const color=clamp(3.5+3.8*(-.43*Y+.24*X+.44*sin(3*u-.35*t))+glow,0,7);
      const size=px*depth*(cloud[i+4]+.4*pulse+(seed>.97?Math.max(0,2*sin(91*seed+2.5*t)):0))*.93;
      ctx.fillStyle=colors[color|0];
      ctx.globalAlpha=clamp(cloud[i+6]*(.54+glow*.76)*depth*depth,.05,.93);
      ctx.fillRect(width*.5+X*width*scale*.5*depth,height*.5-Y*width*scale*.5*depth,size,size);
    }
  };
}
window.memoryOrbit=function(stage){
  let canvas=stage.querySelector('canvas');
  const cloud=makeCloud();
  let draw;
  try{draw=webgl(canvas,cloud)}catch{
    const replacement=canvas.cloneNode();canvas.replaceWith(replacement);canvas=replacement;
  }
  const hardware=!!draw;
  if(!draw)draw=software(canvas,cloud);
  stage.dataset.renderer=hardware?'WebGL':'Canvas';
  let t=1.4,ax=.34,ay=.12,zoom=1,target=0,burst=0,yaw=0,pitch=0,v=0,vy=0;
  let dragging=false,lastX,lastY,last=0,quality=1,slow=0,fast=0,visible=true,frame=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches;
  function resize(){
    const size=canvas.clientWidth;
    if(size<1)return;
    const ratio=Math.min(devicePixelRatio||1,hardware?2:1.5);
    canvas.width=Math.max(1,Math.round(size*ratio));canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
    render();
  }
  function render(){
    const px=clamp(canvas.width/565, .85, 2.7);
    draw(t,burst,ax+yaw,ay+pitch+.27*sin(.43*t),(.253-.023*burst)*zoom,px*(hardware?1.45:1.03),quality);
  }
  function tick(now){
    frame=0;
    if(!visible || document.hidden || paused)return;
    const span=last?now-last:16;
    if(!hardware && span<30){schedule();return}
    const dt=Math.min(span*.001,.06);last=now;
    if(span>(hardware?30:49)){slow++;fast=0}else{fast++;slow=Math.max(0,slow-1)}
    if(slow>14){quality=Math.max(.35,quality-.16);slow=0}
    if(fast>95){quality=Math.min(1,quality+.12);fast=0}
    t+=dt;ax+=dt*(.104+burst*.1);
    if(!dragging){yaw+=v*dt;pitch+=vy*dt;v*=Math.exp(-dt*3);vy*=Math.exp(-dt*3)}
    burst+=(target-burst)*(1-Math.exp(-dt*3.6));
    render();schedule();
  }
  function schedule(){if(!frame && visible && !paused && !document.hidden)frame=requestAnimationFrame(tick)}
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;last=0;schedule()}).observe(stage);
  document.addEventListener('visibilitychange',()=>{last=0;schedule()});
  canvas.addEventListener('pointerdown',e=>{
    dragging=true;v=vy=0;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!dragging)return;
    const dx=(e.clientX-lastX)*5/canvas.clientWidth,dy=(e.clientY-lastY)*5/canvas.clientWidth;
    lastX=e.clientX;lastY=e.clientY;yaw+=dx;pitch-=dy;
    v=clamp(dx*28,-3.2,3.2);vy=clamp(-dy*28,-3.2,3.2);
    if(paused)render();
  });
  canvas.onlostpointercapture=()=>dragging=false;
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();yaw+=e.key==='ArrowRight'?.22:e.key==='ArrowLeft'?-.22:0;
    pitch+=e.key==='ArrowUp'?.22:e.key==='ArrowDown'?-.22:0;
    render();
  });
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();visible=false});
  canvas.addEventListener('webglcontextrestored',()=>{draw=webgl(canvas,cloud);visible=true;resize();schedule()});
  function pause(value){paused=value;stage.classList.toggle('still',value);last=0;schedule()}
  pause(paused);resize();schedule();
  return { pause, get paused(){return paused}, set(value){target=value;if(paused){burst=value;render()}},
    spin(){if(paused){yaw+=.6;render()}else v=3.7},
    reset(){yaw=pitch=v=vy=0;ax=.34;t=1.4;zoom=1;render()} };
};
})();

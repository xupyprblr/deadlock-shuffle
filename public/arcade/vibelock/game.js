import {PI,sin,cos,hypot,abs,min,max,sqrt,clamp,mix,add,sub,mul,dot,cross,unit,up,dist,pos,aimDir,right,sign,TICK,WAVE,TOWER_RANGE,COST,SKILLS,HEROES,stores,categories,tints,goods,owns,wallet,cells,inStore,trade,MILESTONES,readyToBuy,charges,cooldown,upgrade,gain,airTarget,train,bend,span,blocks,scenery,bulletGain,spellGain,reviveDelay,low,solid,cameraFor,trace,spawn,SIDES,FLAG,startGame,wave,protectedBase,allUnits,hiddenFrom,focus,heat,ready,shock,mine,BLOCK,RIPOSTE,CHARGE,blocking,dizzy,falloff,counter,LOCK,BOLT,CELL,ROLL,motionStart,blank,timeStep,room,wireJSON} from '../../js/vibelock-sim.js';
import {AUDIO6} from './voice.js';
import {API_URL,NS,markDev} from '../../js/env.js';
import {setupTouch} from './touch.js';
import {track} from '../../js/analytics.js';

// Vibelock 6.2: отрисовка, управление, звук, меню и сеть. Расчёт боя — js/vibelock-sim.js, сервер комнат — api/vibelock.js.
markDev();
// Статистика: только свой счётчик, без cookies. Каждое имя считается итогом за день, подписи — js/admin-vibelock.js.
// Сетевой бой отмечает один из двух игроков, чтобы не посчитать его дважды.
const stat=name=>track('vl_'+name);
track('pageview',{page:'vibelock'});
window.addEventListener('error',e=>{document.getElementById('err').textContent=e.message+' • '+e.lineno});

// Instanced geometry. Basis vectors form columns in world space.
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 origin;
layout(location=3) in vec3 X;
layout(location=4) in vec3 Y;
layout(location=5) in vec3 Z;
layout(location=6) in vec4 paint;
uniform vec3 eye,rightV,upV,front;
uniform vec2 lens;
out vec3 world,norm,localPos;
out vec4 col;
out vec3 sc;
vec3 shadowClip(vec3 w){
 vec3 l=normalize(vec3(.48,1.14,.72));
 vec3 x=normalize(cross(vec3(0,1,0),l));
 return vec3(dot(x,w)/44.,dot(cross(l,x),w)/38.,-dot(l,w)/80.);
}
void main(){
 world=origin+X*p.x+Y*p.y+Z*p.z;
 norm=normalize(X*normal.x/dot(X,X)+Y*normal.y/dot(Y,Y)+Z*normal.z/dot(Z,Z));
 col=paint;localPos=p;
 if(paint.a>5.){
  col.a-=10.;
  float curve=3.5*sin(world.z*.0951997774);
  float inset=-1.15+1.53*cos(.222*world.z);
  float side=sign(world.x)*smoothstep(4.5,12.,abs(world.x));
  world.x+=curve+side*inset;
  norm=normalize(norm-vec3(0.,0.,norm.x*(.33319922*cos(world.z*.0951997774)-side*.33966*sin(.222*world.z))));
 }
 sc=shadowClip(world);
 #ifdef DEPTH
 gl_Position=vec4(sc,1.);
 #else
 vec3 v=world-eye;
 float z=dot(front,v);
 gl_Position=vec4(dot(rightV,v)/lens.x,dot(upV,v)/lens.y,z*1.001-.16,z);
 #endif
}`;
const frag=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world,norm,sc,localPos;
uniform vec4 feet[16],spark[4];
in vec4 col;
uniform vec3 eye;
uniform sampler2DShadow sun;
out vec4 outputColor;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float grain(vec2 q){
 vec2 a=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.)),f.x),f.y);
}
void main(){
 vec3 n=normalize(norm),l=normalize(vec3(.48,1.14,.72)),v=normalize(eye-world);
 float d=distance(world,eye),diff=dot(l,n),r=clamp(dot(n,v),0.,1.);
 vec3 sh=sc*.5+.5;
 float b=.000185+.00051*(1.-max(0.,diff)),light=1.;
 if(max(abs(sc.x),abs(sc.y))<.998&&diff>0.){
   light=0.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    light+=texture(sun,vec3(sh.xy+vec2(i,j)*.000524,sh.z-b))*(1./9.);
   }
 }
 vec3 ink=col.rgb;
 float streetX=world.x-3.5*sin(world.z*.0951997774);
 float wet=0.,rough=.59,detail=1.-smoothstep(8.,29.,d);
 vec2 uv=world.xz+world.y*vec2(.73,.39);
 float fine=hash(floor(uv*62.)),stain=grain(uv*1.78),worn=grain(uv*.53);
 if(col.a<0.){
  ink*=.824+.091*fine+.111*stain+.111*worn;
  if(col.a< -1.5){
   vec2 cobble=vec2(streetX,world.z)*vec2(1.69,3.8);
   cobble.x+=mod(floor(cobble.y),2.)*.5;
   float variation=hash(floor(cobble));
   vec2 f=abs(fract(cobble)-.5);
   float edge=max(f.x,f.y)+.043*stain;
   float seam=smoothstep(.448,.511,edge);
   float lip=smoothstep(.38,.47,edge)*(1.-seam)*(step(.5,fract(cobble.y))-.33);
   float snow=smoothstep(3.21,5.75,abs(streetX)+.39*sin(world.z*1.67)+.94*sin(world.z*.46)+.94*(worn-.37)+.33*stain);
   float crust=.92+.078*fine+.11*stain-.048*seam;
   wet=(1.-snow)*smoothstep(.335,.68,worn*.58+stain*.42);
   ink=ink*(.78+.26*variation-(.13+.31*detail)*seam+.22*lip-.13*wet);
   ink=mix(ink,vec3(.75,.823,.916)*crust,snow);
   ink+=wet*vec3(.056,.067,.095);
   rough=.74-.63*wet;
  }else if(col.a< -1.1){
   float rust=smoothstep(.57,.81,grain(vec2(world.x+world.z,world.y)*vec2(7.7,.76))*.58+
      .31*stain+.15*fine+.26*(1.-smoothstep(.0,.68,world.y)));
   ink=mix(ink,vec3(.622,.274,.14),.66*rust);
   ink+=vec3(.066,.058,.046)*smoothstep(.68,.81,fine)*stain;
   rough=.34+rust*.42;
  }else if(abs(n.y)<.2&&abs(world.x)>12.){
   vec2 wall=vec2(world.z+world.x,world.y)*vec2(1.82,4.2);
   wall.x+=floor(wall.y)*.5;
   vec2 f=abs(fract(wall)-.5);
   float gap=smoothstep(.404,.503,max(f.x,f.y));
   ink*=.78+.31*hash(floor(wall))+.11*grain(wall*vec2(.618,.09));
   ink=mix(ink,ink*.36+vec3(.156,.127,.119),gap);
   ink*=.76+.24*smoothstep(.01,2.4,world.y+.81*worn);
  }
 }else if(col.a<.5&&d<25.){
   vec2 uv=localPos.xy+localPos.z*vec2(.746,.933);
   float mottling=grain(uv*6.3);
   float scratch=smoothstep(.78,.93,grain(uv*vec2(9.,146.)));
   float rim=smoothstep(.825,.99,max(abs(localPos.x),max(abs(localPos.y),abs(localPos.z))));
   ink*=1.+detail*(.12*(mottling-.5)+.086*(hash(floor(uv*93.))-.5));
   ink+=detail*(.071*scratch+.057*rim*smoothstep(.58,.91,mottling))*vec3(1.,.817,.49);
   rough=mix(.43,.2,step(.27,ink.r-ink.b));
 }
 vec3 ambient=vec3(.367,.426,.571)+n.y*vec3(.121,.15,.167)+n.x*vec3(.075,.021,-.021);
 float spec=pow(max(0.,dot(n,normalize(l+v))),mix(85.,12.,rough));
 vec3 rgb=ink*(ambient+vec3(.907,.754,.591)*light*max(diff,0.))+
 vec3(.018,.019,.036)+vec3(.62,.54,.42)*spec*light*(1.-rough);
 rgb+=pow(1.-r,3.)*mix(vec3(.139,.246,.331),vec3(.441,.329,.218),smoothstep(-.4,.62,diff))*(1.-.52*rough);
 float ao=1.;
 if(world.y<1.6){
  for(int i=0;i<16;i++){
   vec2 delta=world.xz-feet[i].xy;
   float k=max(0.,1.-dot(delta,delta)*feet[i].z);
   ao*=1.-feet[i].w*k*k;
  }
  ao*=1.-.45*(1.-smoothstep(1.75,3.42,length(vec2(world.x,abs(world.z)-33.))));
  rgb*=mix(.72*ao,1.,smoothstep(.03,1.47,world.y));
 }
 float lampZ=abs(mod(world.z+6.,12.)-6.);
 float lampX=abs(abs(streetX)-9.7-1.4*cos(.222*world.z));
 float pool=max(0.,1.-length(vec3(lampX,world.y-2.7,lampZ))/6.);
 rgb+=vec3(.95,.476,.135)*pool*pool;
 for(int i=0;i<4;i++){
  vec3 dL=spark[i].xyz-world;
  float L=dot(dL,dL)+.055;
  float facing=.34+.66*max(0.,dot(n,dL)*inversesqrt(L));
  vec3 color=spark[i].w<0.?vec3(.115,.827,1.):vec3(1.,.277,.044);
  rgb+=color*abs(spark[i].w)*facing*max(0.,1./(.76+L)-.019);
 }
 if(col.a< -1.5){
  float glitter=.29+.5*grain(world.xz*vec2(4.,25.))+.21*stain;
  rgb+=vec3(.617,.31,.11)*glitter*max(0.,1.-lampZ/7.)*pow(max(0.,1.-abs(abs(streetX)-3.36)*.65),2.)*(.44+wet);
  rgb+=vec3(.153,.196,.231)*wet*pow(1.-r,2.);
 }
 rgb=mix(rgb,ink,clamp(col.a,0.,1.));
 float fog=1.-exp(-.000194*d*d-.0014*d);
 rgb=mix(rgb,mix(vec3(.44,.49,.59),vec3(.66,.615,.69),smoothstep(.0,30.,world.y)),min(.98,fog)*(col.a>0.?.62:1.));
 outputColor=vec4(rgb,1.);

}`;
const skyVert=`#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(uv,1.,1.);
}`;
const skyFrag=`#version 300 es
precision highp float;
in vec2 uv;
uniform vec3 rightV,upV,front;
uniform vec2 lens;
out vec4 outputColor;
float hash(vec2 q){vec3 p=fract(vec3(q.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec2 v){
 vec2 a=floor(v),f=smoothstep(vec2(0),vec2(1),fract(v));
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
void main(){
 vec3 v=normalize(front+rightV*uv.x*lens.x+upV*uv.y*lens.y);
 float h=max(0.,v.y);
 vec3 c=mix(vec3(.84,.72,.68),vec3(.29,.375,.56),smoothstep(0.,.37,h));
 c=mix(c,vec3(.07,.11,.21),smoothstep(.21,.93,h));
 float d=distance(v,normalize(vec3(.32,.276,1.)));
 c+=vec3(.35,.34,.23)*exp(-d*5.);
 vec2 q=v.xz/(h+.09)*vec2(2.4,6.);
 float f=.6*noise(q)+.26*noise(q*2.7)+.14*noise(q*6.);
 c=mix(c,vec3(.234,.266,.39),smoothstep(.54,.62,f)*smoothstep(0.,.25,h)*.6);
 c=mix(c,vec3(1.,.984,.856),1.-smoothstep(.081,.084,d));
 outputColor=vec4(c,1.);
}`;
function mesh(n,latitude=0,ratio=1){
 const buff=[],vert=(p,k)=>buff.push(...p,...k);
 function tri(a,b,c,N){if(!N)N=unit(cross(sub(b,a),sub(c,a)));vert(a,N);vert(b,N);vert(c,N)}
 if(!n){
  for(let i=0;i<3;i++)for(let d of [-1,1]){
   let p=[0,0,0];p[i]=d;let N=p.slice();
   let corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>{let a=p.slice();a[(i+1)%3]=x;a[(i+2)%3]=y;return a});
   tri(corners[0],corners[1],corners[2],N);tri(corners[2],corners[3],corners[0],N);
  }
 }else{
  function point(i,j){
   let a=2*PI*i/n,b=latitude?PI*(j/latitude-.5):0,k=latitude?cos(b):j?ratio:1;
   return [sin(a)*k,latitude?sin(b):2*j-1,cos(a)*k];
  }
  for(let i=0;i<n;i++)for(let j=0;j<(latitude||1);j++){
   let a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
   if(!latitude||j!==0)tri(a,b,c);
   if(!latitude||j!==latitude-1)tri(c,d,a);
   if(!latitude){tri(a,b,[0,-1,0],[0,-1,0]);tri(c,d,[0,1,0],up)}
  }
 }
 return new Float32Array(buff);
}
function bevel(){
 const data=[],k=.76;
 function face(a,b,c,d){
  let n=unit(cross(sub(b,a),sub(c,a)));
  if(dot(n,a)<0)n=mul(n,-1);
  for(const p of d?[a,b,c,a,c,d]:[a,b,c])data.push(...p,...n)
 }
 for(let i=0;i<3;i++){
  const p=(a,b,c)=>i===0?[a,b,c]:i===1?[c,a,b]:[b,c,a];
  for(let a of [-1,1]){
   face(p(a,k,k),p(a,k,-k),p(a,-k,-k),p(a,-k,k));
   for(let b of [-1,1])face(p(a,b*k,k),p(a*k,b,k),p(a*k,b,-k),p(a,b*k,-k))
  }
 }
 for(let a of [-1,1])for(let b of [-1,1])for(let c of [-1,1])face([a*k,b,c],[a,b*k,c],[a,b,c*k]);
 return new Float32Array(data)
}

const basic=[mesh(0),mesh(16),mesh(16,10),mesh(10,0,.08),mesh(6),mesh(8,0,.68),mesh(8,5),bevel()];
const batch=()=>basic.map(()=>[]),colors=new Map();
let list=batch();
function rgb(c){
 if(!colors.has(c))colors.set(c,[(c>>16)/255,(c>>8&255)/255,(c&255)/255]);
 return colors.get(c)
}
const axisX=[1,0,0],axisZ=[0,0,1];
let cityWarp=false;
function shape(m,p,x,y,z,c,e=0){
 if(cityWarp){
  e+=10;
  if(m===0){
   const axis=[x,y,z],i=abs(x[2])>abs(y[2])?(abs(x[2])>abs(z[2])?0:2):(abs(y[2])>abs(z[2])?1:2),dir=axis[i];
   const pieces=Math.ceil(abs(dir[2])*1.9);
   if(pieces>1){
    axis[i]=mul(dir,1/pieces);
    for(let j=0;j<pieces;j++)list[0].push(...add(p,mul(dir,(2*j+1)/pieces-1)),...axis[0],...axis[1],...axis[2],...rgb(c),e);
    return
   }
  }
 }
 list[m].push(...p,...x,...y,...z,...rgb(c),e);
}
function box(x,y,z,w,h,d,c,e=0,yaw=0){
 shape(0,[x,y,z],mul(right(yaw),w*.5),[0,h*.5,0],mul(aimDir(yaw,0),d*.5),c,e)
}
function ball(x,y,z,w,h,d,c,e=0,lo=0){
 shape(lo?6:2,[x,y,z],[w,0,0],[0,h,0],[0,0,d],c,e)
}
function cyl(x,y,z,r,h,c,e=0,m=1){
 shape(m,[x,y,z],[r,0,0],[0,h*.5,0],[0,0,r],c,e)
}
function rod(a,b,r,c,e=0,m=1,w=r){
 let y=mul(sub(b,a),.5);if(dot(y,y)<1e-8)return;
 let x=unit(cross(abs(y[1])<.98*hypot(...y)?up:axisZ,y)),z=unit(cross(x,y));
 shape(m,mul(add(a,b),.5),mul(x,r),y,mul(z,w),c,e);
}
function circle(x,y,z,r,c,n=48,w=.055,gap=1,e=1){
 for(let i=0;i<n;i+=gap){
  let a=i*2*PI/n,b=(i+1)*2*PI/n;
  rod([x+r*sin(a),y,z+r*cos(a)],[x+r*sin(b),y,z+r*cos(b)],w,c,e,0);
 }
}
function lighting(g,c){
 const feet=new Float32Array(64),spark=new Float32Array(16);
 let i=0;
 for(let a of allUnits(g)){
  if(i>=16||!a.hp||a.y>2.6||a.cloak>0)continue;
  feet.set([a.x,a.z,a.hero?.515:1.27,(a.hero?.69:.64)/(1+max(a.y,0)*2)],4*i++)
 }
 for(let a of g.h){
  let guard=blocking(a,g.tick),heat=a.burn>0||a.fuse>0||a.run>0;
  let p=add(pos(a,1.49),mul(aimDir(a.yaw,0),guard?.94:.65)),k=a.hp?(guard?-1.36:heat?1.57:a.swing?.phase==='fly'?.88:a.fire>0?.51:0):0;
  if(a.cloak>0)k=0;if(!a.type&&!guard&&!heat)k*=a.t?1:-1;
  spark.set([...p,k],a.t*4)
 }
 for(let m of g.b){
  let k=m.lock?1.3+2.9*(g.tick-m.lock.at)/LOCK:m.bolt?2.45:.61;
  let q=m.bolt?flightPoint(m.bolt,1-(m.bolt.land-g.tick)/BOLT):add(pos(m,4.85),mul(aimDir(m.yaw,0),1.81));
  spark.set([...q,m.hp?(m.t?k:-k):0],8+m.t*4)
 }
 return {feet,spark}
}

function renderer(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
 if(!gl)throw Error('Для игры нужен WebGL 2. Включи аппаратное ускорение в Chrome или Edge и перезапусти браузер.');
 function program(vs,fs){
  let p=gl.createProgram();
  for(let [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(p,s);
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p;
 }
 const world=program(vertex,frag),sun=program(vertex.replace('precision highp float;','#define DEPTH\nprecision highp float;'),'#version 300 es\nprecision highp float;void main(){}'),sky=program(skyVert,skyFrag);
 const size=2048,tex=gl.createTexture(),shadow=gl.createFramebuffer();
 gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 for(let [what,value] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,what,value);
 gl.bindFramebuffer(gl.FRAMEBUFFER,shadow);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Ошибка буфера теней');
 function vao(vertices){
  const id=gl.createVertexArray();gl.bindVertexArray(id);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  let stream=gl.createBuffer();
  for(let i=0;i<=6;i++){
   if(i===2)gl.bindBuffer(gl.ARRAY_BUFFER,stream);
   gl.enableVertexAttribArray(i);
   gl.vertexAttribPointer(i,i===6?4:3,gl.FLOAT,false,i<2?24:64,12*(i<2?i:i-2));if(i>=2)gl.vertexAttribDivisor(i,1)
  }
  return {id,stream,vertices:vertices.length/6,count:0};
 }
 const city=basic.map(vao),actors=basic.map(vao);
 function upload(group){
  for(let i=0;i<basic.length;i++){
   let slot=group[i];slot.count=list[i].length/16;
   gl.bindBuffer(gl.ARRAY_BUFFER,slot.stream);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(list[i]),group===city?gl.STATIC_DRAW:gl.DYNAMIC_DRAW);
  }
 }
 function paint(){
  for(let group of [city,actors])for(let s of group)if(s.count){
   gl.bindVertexArray(s.id);gl.drawArraysInstanced(gl.TRIANGLES,0,s.vertices,s.count)
  }
 }
 list=batch();harbor();upload(city);
 function uniforms(p,c){
  gl.useProgram(p);
  for(let [u,v] of [['eye',c.o],['front',c.f],['rightV',c.r],['upV',c.u]])gl.uniform3fv(gl.getUniformLocation(p,u),v);
  gl.uniform2f(gl.getUniformLocation(p,'lens'),c.tan*canvas.width/canvas.height,c.tan);
 }
 return (g,c,me,effects,now)=>{
  list=batch();scene(g,c,me,effects,now);upload(actors);
  gl.enable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadow);
  gl.viewport(0,0,size,size);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(sun);paint();
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);uniforms(sky,c);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.enable(gl.DEPTH_TEST);uniforms(world,c);
  let lights=lighting(g,c);
  for(let key of ['feet','spark'])gl.uniform4fv(gl.getUniformLocation(world,key+'[0]'),lights[key]);
  paint();
 };
}

const black=0x17202b,rail=0x333647,steel=0x505568,iron=0x293345,cream=0xffe6b1,brass=0xc17b35,orange=0xf05222,
 teamColor=[0x17c6c7,0xf04436],neon=[0x55ffff,0xff5532],white=0xfff9cd;
const orchid=0xde70ff,jade=0x5dffc1,leafGold=0xffc363;
function outfitter(p){
 const [B,S,R]=rig({...p,yaw:p.t?PI:0}),oak=0x70342a,tile=0x123341,light=0xffcd6f,glow=neon[p.t];
 B(0,.14,0,3.8,.29,2.4,black,0,7);
 B(0,1.43,-.34,3.42,2.72,1.45,tile,0,7);
 B(0,1.88,.41,3.08,1.22,.14,0xff9635,.61);
 B(0,.71,.64,3.58,1.04,.98,oak,0,7);
 for(let h of [.33,1.13,1.32,2.7,2.97])B(0,h,h<2?.7:0,3.69,.105,h<2?1.12:2.28,brass);
 for(let d of [-1,1]){
  for(let k=0;k<3;k++){
   let x=d*(.42+.42*k);
   B(x,1.73,.54,.11,1.12,.15,oak);
   B(x,.74,1.14,.074,.72,.07,brass);
   B(x,1.5,.87,.23,.36,.19,[steel,black,teamColor[p.t]][k],0,1);B(x,1.74,.87,.11,.14,.12,brass,0,1)
  }
  B(d*1.63,1.75,.93,.22,2.86,.24,black,0,7);
  for(let y of [1.32,2.11,2.42,2.96])B(d*1.63,y,.93,.28,.107,.28,brass,0,1);
  B(d*1.64,1.94,1.08,.23,.42,.25,light,1,1);
  S(d*1.62,3.24,0,.117,.197,.117,light,.8);
  R([d*1.58,3.08,.81],[0,3.48,.81],.064,brass)
 }
 for(let i=-5;i<=5;i++){
  const c=i%2?teamColor[p.t]:cream;
  R([i*.34,2.92,.17],[i*.34,2.59,1.38],.171,c,0,0,.097);
  B(i*.34,2.55,1.34,.34,.23,.16,c,0,7)
 }
 B(0,3.12,.88,2.21,.6,.21,black,0,7);B(0,3.4,.9,2.13,.05,.22,light);
 for(let d of [-1,1])for(let q of [-1,1])R([0,3.13+d*.25,1.02],[q*.25,3.13,1.02],.046,light,1);
 for(let j of [-1,1])for(let i=0;i<3;i++)B(j*.68,3.14+.091*(i-1),1.01,.63-.136*abs(i-1),.035,.04,glow,1);
 B(0,1.66,.68,.67,.67,.43,black,0,1);S(0,2.09,.72,.32,.32,.27,oak);B(0,2.06,.87,.48,.19,.23,black,0,7);
 for(let d of [-1,1])S(.105*d,2.07,1,.041,.045,.02,glow,1);
 B(0,2.32,.74,.78,.09,.7,black,0,1);B(0,2.41,.74,.5,.18,.5,black,0,1);
 for(let i=0;i<3;i++)B(0,1.71-i*.15,.9,.09,.09,.07,brass,0,1);
 circle(p.x,.056,p.z,6.54,glow,84,.025,2,.75);
}
function regalia(a,B,S,R,P,pose,time,tick,step,rel,recoil){
 const mask=a.type===2,cloth=a.flare>tick?0xdd9459:mask?0x51205e:0x115558,
 shadow=mask?0x261231:0x112f34,trim=mask?0x972d99:0x228881,light=mask?orchid:jade,
 gold=leafGold,skin=0x9c5030,hair=0x221422,fold=a.crouch||0,
 flourish=a.castAt?max(0,sin(PI*clamp((tick-a.castAt)/28,0,1))):0;
 S(0,1.39,0,.359,.47,.268,cloth);B(0,1.22,0,.626,.295,.46,shadow,0,1);
 B(0,1.07,0,.65,.105,.508,brass,0,1);B(0,1.067,.268,.173,.153,.045,gold,0,7);
 for(let i=-3;i<=3;i++){
  let t=i*.393,u=sin(t),v=-cos(t),bend=sin(4.5*time+i*.48)*.06+abs(step)*.2+(a.dance?.15:0);
  let edge=[u*.415+.08*step,.39+fold*.36+.051*abs(i)+bend*.42,v*(.345+bend)-.094];
  R([u*.273,1.17,v*.18],edge,.13,abs(i)%2?cloth:shadow,0,5,.119);
  const k=[edge[0],edge[1],edge[2]-.099];
  if(i===-3||i===3||i===0)R([u*.32,1.04,v*.29],k,.018,gold,.19,4);
  S(...k,.036,.059,.03,brass)
 }
 for(let d of [-1,1]){
  R([d*.21,1.66,.189],[0,1.13,.245],.056,shadow,0,4,.038);
  R([d*.238,1.66,.207],[0,1.14,.285],.016,gold,.17,4);
  R([d*.32,1.68,-.102],[0,1.1,-.289],.034,brass,0,4);
  R([d*.343,1.64,-.145],[0,1.23,-.328],.014,gold,.36,4);
  S(d*.36,1.51,0,.206,.209,.277,cloth);
  B(d*.36,1.54,0,.391,.059,.561,brass,0,1);
  for(let k=0;k<6;k++){
   let x=d*(.05+k*.076),y=1.6+.103*sin(k*.59);
   S(x,y,-.101,.113,.126,.184,mask?k%2?0xd799ac:0xf5cba3:trim)
  }
  for(let j=0;j<8;j++){
   let f=j/7;
   S(d*.39*f,1.31+f*f*.31,-.282+.062*f,.023,.023,.023,gold,.32)
  }
 }
 B(0,1.43,-.282,.27,.325,.081,brass,0,5);
 B(0,1.43,-.328,.176,.261,.051,shadow,0,5);
 S(0,1.427,-.352,.068,.107,.044,light,.93);
 B(0,1.69,0,.56,.241,.494,shadow,0,5);
 B(0,1.765,0,.553,.036,.503,gold,0,1);
 if(mask){
  S(0,1.962,.051,.23,.302,.233,skin);S(0,2.066,-.028,.279,.283,.259,hair);
  for(let i=-4;i<=4;i++){
   let u=sin(i*.398),v=-cos(i*.398),y=1.97+.052*cos(i*2+time*2);
   S(u*.223,y,v*.21,.119,.242,.125,i%3?hair:0x442438);
   R([u*.304,y+.116,v*.309],[u*.303,y-.106,v*.312],.009,0x854466,0,4)
  }
  for(let d of [-1,1]){
   S(.112*d,2.038,.246,.151,.117,.062,cream);
   R([d*.011,2.042,.302],[d*.231,2.112,.293],.022,gold);
   R([d*.054,2.021,.305],[d*.178,2.049,.298],.026,hair);
   S(d*.106,2.028,.329,.024,.016,.018,light,1);
   for(let j=0;j<3;j++)R([d*(.102+.04*j),1.999,.287],[d*(.121+.048*j),1.958-.026*j,.254],.009,brass);
   S(.24*d,1.856,.061,.034,.079,.031,gold);
  }
  R([0,2.133,.3],[0,1.955,.32],.033,gold,0,3);
  S(0,1.862,.255,.063,.021,.022,0x73112c);
  for(let j=0;j<6;j++){
   let x=-.23-.077*j,y=2.635-.077*j,z=-.26+.082*sin(time*4+j*.44);
   let joint=[(x-.239)*.5,2.29+.117*cos(j*.5),-.11];
   R([-.218,2.11,.072],joint,.069,trim,0,5,.049);
   R(joint,[x,y,z],.081,j%2?0x8c36b4:0x5d1a76,0,3,.035);
   R([-.238,2.12,.084],[x,y,z-.012],.012,j%2?gold:light,.45,4)
  }
  S(-.237,2.142,.092,.098,.104,.094,gold);S(-.238,2.142,.163,.065,.072,.054,light,.8)
 }else{
  B(0,1.974,0,.578,.511,.553,black,0,1);
  B(0,2.227,0,.695,.482,.68,0x976332,0,5);
  B(0,2.239,0,.662,.356,.649,0x184340,0,5);
  for(let i=0;i<16;i++){
   let x=sin(i*PI/8),z=cos(i*PI/8);
   R([x*.34,2.079,z*.34],[x*.205,2.458,z*.205],.019,gold,.13,4);
   if(abs(i-8)<6||i===0)R([x*.279,1.749,z*.279],[x*.295,2.035,z*.295],.018,brass,0,4);
   S(.365*x,2.11,.365*z,.019,.036,.019,gold,.31)
  }
  for(let y of [1.78,1.862,2.02,2.075,2.416])B(0,y,0,y===2.02?.868:y>2.1?.523:.726,.053,y===2.02?.868:y>2.1?.523:.726,brass,0,1);
  for(let d of [-1,1]){
   S(.127*d,1.947,.28,.064,.035,.038,jade,1);
   R([d*.136,2.434,0],[0,2.611,0],.028,gold)
  }
  S(0,2.617,0,.067,.067,.067,brass)
 }
 if(mask){
  // Two weighted satin ribbons follow the stride and the turn of the torso.
  for(let d of [-1,1]){
   let a1=[d*.156,1.707,-.245],a2=[d*.334,1.46,-.359],a3=[d*.399+.074*sin(time*4),1.02,-.406-abs(step)*.123],a4=[d*.47+.142*sin(time*3.1-d),.68+fold*.23,-.512-.205*abs(step)];
   R(a1,a2,.064,0x752679,0,0,.032);R(a2,a3,.066,0x912776,0,0,.028);
   R(a3,a4,.079,0x932c8f,0,5,.029);
   R(add(a2,[0,.02,-.042]),add(a3,[0,0,-.041]),.009,gold,.12,4);S(...a4,.038,.071,.038,gold)
  }
  for(let j=0;j<11;j++){
   let f=(j-5)*.24;
   S(.316*sin(f),1.10,-.254*cos(f),.016,.031,.019,gold,.22)
  }
 }else{
  // Mantle, bell-shaped reliquary, fluted bronze epaulettes.
  for(let d of [-1,1]){
   B(d*.41,1.54,0,.484,.248,.592,shadow,0,5);
   B(d*.41,1.482,0,.488,.052,.61,brass,0,1);
   for(let j=0;j<5;j++){
    const u=j*.56;
    R([d*.381,1.698,-.08],[d*(.413+.221*sin(u)),1.501,-.293*cos(u)],.018,gold,.14,4);
    let y=1.38-.086*sin(u);
    R([d*(.411+.231*sin(u)),1.47,-.297*cos(u)],[d*(.428+.245*sin(u)),y,-.308*cos(u)],.019,brass,0,4)
   }
   for(let j=0;j<8;j++){
    let f=(j+1)/8;
    S(d*.389*f,1.076+.39*f*f,-.301,.029,.028,.03,gold,.38)
   }
  }
  B(0,1.318,-.327,.415,.484,.344,0x916331,0,5);
  B(0,1.123,-.327,.539,.095,.379,brass,0,1);
  B(0,1.263,-.473,.278,.218,.088,shadow,0,1);
  B(0,1.263,-.521,.045,.214,.011,jade,1);
  B(0,1.301,-.521,.15,.042,.011,jade,1);
  S(.072*sin(a.step)*abs(step),1.036,-.331,.072,.076,.064,jade,.94)
 }

 if(pose.active)return;
 for(let d of [-1,1]){
  let f=mask?d===((a.dance?Number(!!a.noteHand):a.ammo%2)*2-1)?recoil:0:recoil*.53,spin=a.dance?.164*sin(time*17+d*1.5):0;
  let arm=[d*.483,1.237+flourish*.137,.273],hand=[d*(.421+spin),1.405+rel+flourish*.232,.713-f+flourish*.17];
  if(!mask&&d<0)hand=[-.393,.98+flourish*.551,.514];
  R([d*.38,1.542,0],arm,.151,cloth,0,5);
  S(...arm,.145,.154,.133,shadow);
  R(arm,hand,.122,shadow,0,5);
  for(let k of [.61,.79,.92])R(add(arm,mul(sub(hand,arm),k-.041)),add(arm,mul(sub(hand,arm),k)),.127,k===.79?trim:gold,0,1);
  S(...hand,.119,.119,.136,black);
  const [x,y,z]=hand;
  if(mask){
   B(x,y+.086,z+.168,.133,.159,.459,brass,0,7);
   B(x,y+.16,z+.16,.114,.048,.449,gold);
   R([x,y+.093,z+.313],[x,y+.093,z+.56],.061,black);
   R([x,y+.093,z+.485],[x,y+.093,z+.55],.073,gold);
   B(x,y+.093,z-.07,.059,.051,.041,light,1)
  }else if(d===1){
   R([x,y-.842,z],[x,y+.41,z],.042,brass);
   B(x,y+.48,z,.173,.29,.184,light,1,1);
   for(let t of [-1,1]){
    B(x,y+.48+t*.165,z,.314,.065,.314,gold,0,5);
    R([x+t*.123,y+.32,z],[x+t*.123,y+.65,z],.018,brass)
   }
   B(x,y+.717,z,.267,.154,.274,brass,0,3)
  }else{
   B(x,y-.22,z,.324,.351,.324,brass,0,5);B(x,y-.37,z,.429,.073,.429,gold,0,1);S(x,y-.41,z,.068,.086,.068,jade,1)
  }
 }
}
function thrall(m,time,tick){
 const [B,S,R]=rig(m,.024*sin(time*6+m.id)),dye=teamColor[m.t],bone=0xffefc6;
 if(m.summon==='grave'){
  B(0,.169,0,1.42,.312,.817,iron,0,7);
  B(0,.871,0,1.092,1.441,.507,rail,0,7);S(0,1.522,0,.545,.462,.254,rail);
  for(let d of [-1,1]){
   B(d*.436,.946,0,.067,1.35,.557,brass);
   B(0,1.187,.28*d,.101,.798,.042,jade,1);B(0,1.334,.28*d,.544,.092,.042,jade,1);
   for(let j=0;j<3;j++)B(0,.46+.093*j,.268*d,.476-.072*j,.025,.034,cream)
  }
  S(0,1.898,0,.093,.203,.093,dye,1);circle(m.x,.094,m.z,1.44,jade,24,.027,2);return
 }
 const skull=m.summon==='skull',h=skull?.74:1.415,z=skull?0:.19;
 S(0,h,z,.283,.257,.231,bone);B(0,h-.158,z+.072,.341,.26,.282,bone,0,7);
 for(let d of [-1,1]){
  S(d*.109,h,z+.19,.088,.082,.059,black);
  S(d*.109,h,z+.232,.042,.044,.036,jade,1);
  for(let j=0;j<2;j++)B(d*(.027+j*.052),h-.207,z+.216,.019,.118,.023,iron)
 }
 if(skull){
  for(let i=0;i<5;i++)S(.103*sin(i+time*8),h+i*.063,-.118-i*.097,.114-i*.019,.158-i*.018,.14,jade,.94);
  return
 }
 const stride=sin(m.step)*min(1,m.walk*.21),hit=clamp((m.kick-tick||0)/16,0,1);
 R([0,.56,0],[0,1.236,.146],.269,0x18443d,0,5);B(0,1.055,.128,.638,.122,.434,dye,0,4);
 for(let d of [-1,1]){
  R([d*.143,.63,0],[d*.179,.116,.28*stride*d],.112,iron,0,4);
  R([d*.27,1.166,.164],[d*.338,1.066+.152*d*stride,.617+.3*hit],.099,black,0,4);
  S(d*.338,1.066+.152*d*stride,.617+.3*hit,.091,.109,.138,jade,.53)
 }
}
function spells5(g,time,me){
 for(let f of g.needles){
  const u=(g.tick-f.at)/(f.end-f.at),v=sub(f.p,f.o),p=add(f.o,mul(v,u));
  rod(p,add(p,mul(unit(v),-.78)),.047,orchid,1,3);ball(...p,.081,.081,.081,white,1,1)
 }
 for(let w of g.hands){
  for(let j=-w.r;j<=w.r;j+=1){
   let x=w.x+w.dx*j,z=w.z+w.dz*j,h=clamp((g.tick-w.at)*.084,0,1)*(.64+.118*sin(time*6.4+j));
   cyl(x,.043,z,.481,.053,0x154348,.55,4);cyl(x,h*.44,z,.128,h*.81,0x187052,.58,5);
   ball(x,h,z,.119,.171,.112,jade,.74,1);
   for(let d=-1;d<=1;d++)rod([x+d*.081,h,z],[x+.124*d,h+.253-.054*abs(d),z+.069],.032,jade,.91,4)
  }
 }
 for(let a of g.h){
  if(!a.hp||hiddenFrom(g.h[me],a))continue;
  if(a.dance>0){
   const f=aimDir(a.yaw,0);
   for(let t of [-1,1]){
    let v=add(pos(a,.085),mul(aimDir(a.yaw+t*.567,0),min(16,solid(pos(a,.085),aimDir(a.yaw+t*.567,0),16))));
    rod(pos(a,.085),v,.021,orchid,1,4)
   }
  }
  if(a.sleep>0||a.cloak>0||a.dance>0){
   const h=a.sleep?2.54:.41;
   for(let j=0;j<15;j++){
    const t=j*2.39+time*(a.dance?8:2),r=a.sleep?.44:.64+.15*sin(t);
    ball(a.x+sin(t)*r,a.y+h+.11*j+.083*sin(t*4),a.z+cos(t)*r,.038,.058,.038,j%2?orchid:white,1,1)
   }
   if(a.dance)circle(a.x,a.y+.072,a.z,1.28,orchid,42,.038,2)
  }
  if(a.root>0)for(let k=0;k<3;k++)circle(a.x,a.y+.11+k*.17,a.z,.51,jade,18,.032)
 }
}

function streetFurniture(){
 const gold=0xe6a953,ruby=0xb53326,milk=0xffeca7,coal=0x17202b,chrome=0x96a6a8,glass=0x334759,pine=0x1d534c,blue=0x183a62;
 for(let {kind,x,z,s} of scenery){
  let [B,S,R,P]=rig({x,y:0,z,yaw:s>0?0:PI});
  const lamp=(u,y,v,w,k)=>S(u,y,v,w,w,w,k,1);
  if(kind==='cab'||kind==='sedan'){
   let taxi=kind==='cab',col=taxi?0xf9a51f:0x9c303e,roof=taxi?0xfac450:0x622a37;
   B(0,.35,0,2.1,.4,4.52,coal,0,7);
   B(0,.741,0,2.25,.78,4.69,col,0,7);
   B(0,1.121,.019,2.015,.113,4.07,chrome,0,7);
   B(0,1.404,-.18,1.913,.682,2.449,glass,0,7);
   B(0,1.378,-.18,1.936,.093,2.493,0x709199,.43,7);
   B(0,1.78,-.18,2.04,.17,2.45,roof,0,7);
   if(taxi){
    B(0,1.948,-.06,.77,.247,.29,coal,0,7);
    for(let d of [-1,1]){
     B(0,1.956,d*.145-.06,.66,.17,.036,milk,.92);
     for(let j=0;j<4;j++)B((j-1.5)*.136,1.954,d*.169-.06,.068,.11,.016,coal)
    }
   }else B(0,1.876,-.18,1.86,.064,2.21,0xd4e1f3,0,7);
   for(let d of [-1,1]){
    B(0,.368,2.344*d,2.31,.172,.151,chrome,0,7);
    B(0,.641,2.359*d,.693,.238,.077,d<0?milk:black,.35,7);
    B(d*.998,1.42,-.33,.059,.67,.085,col,0,7);
    B(d*1.092,.895,0,.073,.064,4.21,chrome,0,7);
    B(d*1.123,.615,0,.056,.293,2.104,col,0,7);
    B(d*1.113,1.262,.683,.293,.165,.242,chrome,0,7);
    for(let j of [-1,1]){
     R([d*.943,1.133,j*1.167-.17],[d*.848,1.785,j*1.027-.17],.063,col,0,7);
     B(d*1.138,.803,.501*j-.13,.041,.057,.228,chrome,0,7);
     let k=j*1.444;
     B(d*.95,.783,k,.454,.31,1.063,col,0,7);
     for(let [i,c] of [black,0x33303a,cream,coal,chrome].entries()){
      R([d*.848,.411,k],[d*(1.151+i*.025),.411,k],[.418,.374,.337,.269,.216][i],c,0,1)
     }
     S(d*1.249,.411,k,.052,.151,.151,col)
    }
    if(taxi)for(let j=-10;j<=10;j++)B(1.121*d,1.011+.074*(j%2===0),j*.17,.049,.079,.161,black);
    for(let j of [0,1]){
     let u=d*(.719+j*.229);
     R([u,.837,2.216],[u,.837,2.341],.129,chrome);
     lamp(u,.839,2.358,.09,milk);
     B(u,.849,-2.323,.179,.146,.075,0xff3d13,1,7)
    }
   }
   B(0,.817,2.354,1.065,.421,.097,coal,0,7);
   for(let j=-4;j<=4;j++)B(j*.117,.814,2.414,.041,.369,.046,chrome);
   B(0,1.132,1.647,.11,.055,.94,chrome)
  }else if(kind==='drum'){
   const col=(z*x>0?0x9a3b28:0x316568);
   B(0,.698,0,1.08,1.378,1.08,col,0,1);
   for(let h of [.058,.364,1.051,1.359])B(0,h,0,1.126,.077,1.126,black,0,1);
   B(0,1.397,0,1.04,.024,1.04,steel,0,1);
   B(-.247,1.423,.219,.177,.056,.177,brass,0,4);
   B(0,.727,0,1.096,.351,1.096,0xdfb059,0,1);
   for(let j=0;j<12;j++){
    let t=j*PI/6;
    R([.553*sin(t),.563,.553*cos(t)],[.553*sin(t+.262),.899,.553*cos(t+.262)],.05,black,0,7,.074)
   }
  }else if(kind==='kiosk'){
   B(0,1.584,0,2.75,3.126,3.202,pine,0,7);
   B(0,1.96,0,2.785,1.876,3.244,coal,0,7);
   B(0,3.197,0,2.998,.474,3.451,pine,0,7);
   B(0,3.48,0,3.068,.183,3.553,0xd7e3ed,0,7);
   for(let d of [-1,1]){
    B(0,2.777,1.642*d,2.686,.413,.136,gold);
    B(0,3.197,1.736*d,2.613,.286,.034,milk,.87);
    for(let j=-5;j<=5;j++){
     B(j*.207,3.197,1.772*d,.11,.18,.033,j%3?coal:ruby);
     B(j*.223,.542,1.609*d,.058,.856,.078,0x396957);
    }
    B(0,1.872,1.61*d,2.33,1.353,.103,glass);
    B(0,2.256,d*1.68,2.176,.532,.048,0xe69d55,.79);
    for(let i=-1;i<=1;i++)B(i*.683,1.876,d*1.704,.063,1.433,.064,brass);
    B(d*1.411,1.85,0,.113,1.55,2.624,0xcb7941,.51);
    B(d*1.544,1.097,0,.483,.184,3.109,brass,0,7);
    B(d*1.422,2.593,0,.21,.203,2.94,gold);
    for(let i=-3;i<=3;i++){
     B(d*1.495,1.568,i*.373,.095,.786,.325,i%3===0?cream:i%3===1?ruby:0x466677);
     B(d*1.55,1.756,i*.373,.035,.075,.266,coal);
     B(d*1.55,1.528,i*.373,.035,.238,.252,gold)
    }
    for(let e of [-1,1])B(1.317*d,1.54,1.547*e,.181,3.034,.176,brass,0,7)
   }
  }else if(kind==='metro'){
   B(0,.301,0,3.114,.603,4.785,0x383942,0,7);
   for(let i=-5;i<=5;i++)B(0,.573,.42*i,2.875,.104,.36,steel);
   for(let d of [-1,1]){
    B(d*1.485,.605,0,.146,1.17,4.75,pine);
    B(d*1.485,1.155,0,.218,.14,4.79,gold,0,7);
    for(let j=-4;j<=4;j++)B(d*1.585,.718,j*.483,.111,.821,.078,iron);
    for(let z of [-2.235,2.235]){
     B(d*1.431,1.24,z,.135,2.48,.135,pine,0,1);
     lamp(d*1.431,2.52,z,.235,0x92ffc5);
     B(d*1.431,2.687,z,.41,.068,.41,brass,0,1)
    }
    B(0,.838,d*2.35,2.94,.546,.156,pine);
    for(let k=-1;k<=1;k++)S(k*.53,.844,d*2.439,.165,.165,.038,[orange,0xffc530,0x72cf91][k+1],.81)
   }
  }else if(kind==='hydrant'){
   B(0,.46,0,.506,.926,.506,ruby,0,1);S(0,.894,0,.294,.206,.294,ruby);
   for(let y of [.08,.798])B(0,y,0,.631,.12,.631,iron,0,1);
   R([-.404,.573,0],[.404,.573,0],.166,ruby);R([-.421,.573,0],[.421,.573,0],.11,gold,0,4)
  }else if(kind==='mail'){
   B(0,.781,0,1.213,.928,1.063,blue,0,7);R([-.58,1.05,0],[.58,1.05,0],.503,blue);
   for(let d of [-1,1]){
    B(0,1.117,d*.523,1.037,.142,.065,coal);
    B(0,.823,d*.547,.617,.276,.055,cream);
    for(let e of [-1,1])B(d*.432,.22,e*.402,.156,.44,.144,iron)
   }
  }else{
   B(0,1.344,0,1.36,2.721,1.41,glass,0,7);
   for(let d of [-1,1]){
    for(let e of [-1,1])B(d*.659,1.4,e*.678,.126,2.8,.12,brass);
    for(let h of [.57,1.57,2.52])B(0,h,0,1.451,.089,1.49,pine);
    B(0,2.689,.726*d,1.33,.217,.024,white,.82)
   }
   B(0,2.884,0,1.618,.183,1.577,iron,0,7)
  }
 }
}

function harbor(){
 cityWarp=true;
 let seed=10589;
 function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const pick=a=>a[Math.floor(rand()*a.length)];
 const beam=(a,b,w=.08,c=iron)=>rod(a,b,w,c,0,0);
 const wire=(a,b,sag=.9,w=.023)=>{
  let old=a;
  for(let i=1;i<=12;i++){
   let p=add(a,mul(sub(b,a),i/12));p[1]-=sag*sin(PI*i/12);rod(old,p,w,black,0,0);old=p
  }
 };
 box(0,-.24,0,28,.46,86,0x6a6771,-2);
 box(0,-.012,0,9,.03,81,0x4e5066,-2);
 for(let d of [-1,1]){
  let s=d*1.72;
  box(d*4.52,.012,0,.13,.048,82,0xd39852);
  box(d*9.4,.02,0,5.25,.04,82,0xab8977,-2);
  for(let x of [s,s+d*.2]){
   box(x,.008,0,.17,.03,81,black);box(x,.028,0,.078,.024,81,0xcba382);
  }
  for(let j=-38;j<=38;j+=2){
   box(d*3.93,.017,j,.105,.02,1.08,0xddb780);
   if(j%6===0){
    box(6.32*d,.018,j,.63,.03,1.12,black);
    for(let k=-4;k<=4;k++)box(6.32*d,.055,j+k*.115,.6,.015,.045,steel);
   }
   if(j%4===0)box(11.9*d,.24,j,.85,.44,3.98,j%8?iron:0xc9924c);
  }
  for(let j of [10.5,11.25,12,24,24.75,25.5]){
   for(let v of [-1,1])box(v*.35,.048,j*d,.82,.014,.135,j>20?teamColor[d>0?1:0]:0xe3ad62,.18,d*v*.55)
  }
  box(d*13,1.36,0,1.22,2.7,85,0x554351,-1);box(d*12.98,2.87,0,1.5,.38,85,rail);
  for(let j=-40;j<=40;j+=4){
   box(d*12.36,1.57,j,.34,3.14,.42,iron);box(d*12.26,1.5,j,.38,.18,.44,brass);
   box(d*12.3,1.82,j+1.94,.26,.18,3.42,0x512d28);
   box(d*12.14,1.8,j+1.94,.035,.086,3.21,0xff9f50,1);
  }
  for(let z of [-35,-24,-12,12,24,35]){
   let x=d*11.87;
   cyl(x,3.63,z,.115,7.26,iron);cyl(x,1,z,.23,2,black);
   beam([x,7.25,z],[x-d*1.75,7.25,z]);beam([x,6.18,z],[x-d,7.23,z],.05);
   box(x-d*1.53,7.15,z,1.14,.25,.5,black);box(x-d*1.53,7,z,1,.084,.4,white,1);
   if(z!==35)wire([x,7.22,z],[x,7.22,z===-12?12:z===-35?-24:z===24?35:z+12],1.2);
  }
 }
 for(let z of [-21,21]){
  wire([-13,9.3,z],[13,9.3,z],1.75,.034);
  for(let j=-4;j<=4;j++){
   let h=9.3-1.75*cos(j*.28);
   cyl(j*2.35,h-.08,z,.06,.24,black);ball(j*2.35,h-.24,z,.092,.146,.092,white,1,1);
  }
 }
 for(let i=0;i<150;i++){
  let x=rand()*22-11,z=rand()*78-39;
  box(x,abs(x)>6.7?.056:.019,z,.04+rand()*.21,.01,rand()*.52,pick([0x4e4951,0x5d5257,0xc3a17b]),0,rand()*3);
 }
 // The old loading gantries and overhead pipes
 for(let d of [-1,1]){
  let z=d*39.96;
  box(0,2.4,z+d*1.5,28,5,1.65,0x743c36,-1);
  box(0,4.87,z+d*.85,29,.37,.98,iron);
  for(let i=-12;i<=12;i+=4){
   box(i,2.32,z+.33*d,3.76,4.69,.55,iron);
   for(let j=0;j<8;j++)box(i,.3+j*.52,z,3.6,.41,.19,steel);
   box(i,4.54,z-.12*d,2.32,.19,.096,neon[d>0?1:0],1)
  }
  for(let s of [-1,1]){
   if(d===1)for(let i=0;i<5;i++){
    let Z=-34+i*17,X=(17+rand()*3.5)*s,H=5+rand()*8;
    let c=pick([0x5c414b,0x77524c,0x344653,0x423749,0x6b494a]);
    box(X,H/2,Z,8,H,15.2,c,-1);
    box(X,H+.25,Z,8.52,.47,15.7,iron);
    for(let v of [-1,1]){
     box(X-4*s,H/2,Z+v*7.35,.61,H,.5,0x663739);
     box(X-4.1*s,H-.21,Z+v*6.92,.17,.4,.18,cream)
    }
    for(let k=-2;k<=2;k++)for(let y=4.46;y<H-.85;y+=2.8){
     box(X-4.02*s,y,Z+k*2.7,.18,2.13,1.87,black);
     for(let q of [-1,1])for(let f of [-1,1]){
      let lit=rand()<.44;
      box(X-4.15*s,y+q*.478,Z+k*2.7+f*.42,.072,.85,.728,lit?0xffce81:0x364058,lit?.78:0);
     }
    }
    if(i%2===0){
     let Y=H+3;for(let u of [-1,1])for(let v of [-1,1])box(X+u*1.36,H+1,Z+v*1.35,.2,2,.2,black);
     cyl(X,Y+1,Z,2.5,3.8,0x6d4543);
     for(let u of [-1,0,1])cyl(X,Y+1+u*1.52,Z,2.55,.19,black);
     cyl(X,Y+3.74,Z,2.73,1.87,iron,0,3);
    }
    if(i===2){
     rod([X-4.6*s,3.8,Z-10],[X-4.6*s,3.8,Z+10],.37,brass);
     for(let t=-9;t<=9;t+=3)cyl(X-4.6*s,3.8,Z+t,.47,.6,black)
    }
   }
   if(d===-1)continue;let x=11.4*s;
   box(x,4.84,0,.65,9.68,1.2,black);
   for(let j of [-1,1])box(x+s*.18,4.95,j*.66,.85,9.9,.26,0xa65833);
   beam([x,5,0],[x-s*3.8,8.8,0],.23);
   box(x,7.2,0,.82,.32,1.76,brass);
  }
  if(d===1){
   for(let v of [-1,1]){
    box(0,8.85,v*.68,26,.36,.33,black);box(0,10.45,v*.68,26,.32,.34,black);
    for(let i=-12;i<12;i+=2)beam([i,8.88,v*.68],[i+1,10.43,v*.68],.098,0xa75331),beam([i+1,10.43,v*.68],[i+2,8.88,v*.68],.096,0xa75331);
    box(0,9.59,v*.88,4.8,2.84,.23,black);
    for(let i of [-1,1]){
     box(i*2.22,9.59,v*1.02,.08,2.48,.06,brass);
     box(0,9.59+i*1.26,v*1.02,4.48,.08,.06,brass)
    }
    
    for(let i=0;i<2;i++)for(let j=0;j<7;j++){
     let [dx,dy]=[[0,.96],[-.54,.48],[.54,.48],[0,0],[-.54,-.48],[.54,-.48],[0,-.96]][j];
     if((i===0?j!==3:j===0||j===2||j===5))box(-v*((i-.5)*1.57+dx),9.59+dy,v*1.07,dx?.2:1.28,dx?1.12:.17,.09,0xffc45b,1);
    }
   }
   for(let h of [9.07,9.78])rod([-14,h,0],[14,h,0],.34,brass)
  }
  for(let i=0;i<32;i++){
   let x=rand()*120-60,z=d*(50+rand()*47),h=rand()*14+5;
   box(x,h*.5,z,4+rand()*10,h,6,0x66485a);
   if(i%3===0){
    let hh=h+rand()*13+3;
    cyl(x,hh/2,z,1.54,hh,0x763e36,0,5);
    for(let j=0;j<3;j++)cyl(x,hh-j*1.76,z,1.18,.72,j===0?iron:0xce8965);
   }
  }
  for(let s of [-1,1]){
   const x=s*19,z=d*50,H=s*d>0?18:22;
   for(let u of [-1,1]){
    beam([x+u*4,0,z],[x+u,H,z],.58);
    beam([x+u*4,0,z+4],[x+u,H,z],.48)
   }
   box(x,H,z,6,1.42,3.98,0xb85e30);
   box(x+2*s,H+1.6,z,3.46,2.4,2.7,iron);
   let tip=[x-s*14,H+8,z];
   beam([x,H,z],tip,.37,brass);beam([x,H+1.78,z],add(tip,[0,1,0]),.34,brass);
   for(let j=0;j<14;j++)beam([x-s*j,H+j*8/14,z],[x-s*(j+1),H+1.76+(j+1)*7.28/14,z],.14);
   beam([x,H,z],[x+s,H+6,z],.25);
   beam([x+s,H+6,z],tip,.06);beam(tip,add(tip,[0,-6,0]),.052);
   box(tip[0],H+2,z,.49,1,.49,black)
  }
 }
 const snow=0xd6e3ec,gilt=0xc38b51,windowLight=0xffce82,lantern=0xff993a,wall=0x354151;
 const letters={
  'П':['111','101','101','101','101'],'О':['111','101','101','101','111'],'Р':['111','101','111','100','100'],'Т':['111','010','010','010','010'],
  'Б':['111','100','111','101','111'],'А':['010','101','111','101','101'],'К':['101','101','110','101','101'],
  'И':['1001','1001','1011','1101','1001'],'Н':['101','101','111','101','101']
 };
 function neonSign(x,z,text,tint){
  const y=7.6,side=Math.sign(x),w=.208;
  for(let f of [-1,1]){
   box(x,y,z,1.62,6,.47,0x1e1b31);
   for(let s of [-1,1]){
    box(x+.74*s,y,z+f*.23,.065,5.89,.12,gilt);
    box(x,y+2.91*s,z+f*.23,1.5,.07,.07,tint,1);
    beam([x,y+s*2.35,z],[x+side*2.15,y+s*2.35,z],.085);
    for(let i=0;i<13;i++)ball(x+.72*s,y-2.64+.44*i,z+f*.31,.041,.046,.046,windowLight,1,1);
   }
   for(let [i,k] of [...text].entries())for(let [row,str] of letters[k].entries())for(let j=0;j<str.length;j++)if(str[j]==='1'){
    box(x-f*w*(j-(str.length-1)/2),y+(text.length*.5-i-.5)*1.32+(2-row)*w,z+f*.253,w*.86,w*.89,.12,tint,1);
   }
  }
 }
 for(let s of [-1,1]){
  let x=12.52*s;
  for(let j=-36;j<=36;j+=8){
   let H=7.4+rand()*5.28,stone=j%3?wall:0x724653;
   box(x+s*.87,H/2,j,2.4,H,7.92,stone,-1);
   for(let y of [3.52,H]){box(x-s*.43,y,j,.62,.22,8,iron);box(x-s*.5,y+.16,j,.62,.117,8,snow)}
   for(let h of [-1,1])box(x-s*.41,H/2,j+h*3.8,.4,H,.33,0x75615c);
   for(let i=0;i<3;i++){
    let z=j+(i-1)*2.29;
    box(x-s*.42,1.68,z,.19,2.66,2.1,black);
    box(x-s*.52,1.75,z,.06,2.2,1.89,i===1?0x344257:0xdb873c,i===1?.12:.65);
    for(let f of [-1,1]){
     box(x-s*.59,1.72,z+f*.523,.1,2.33,.06,black);box(x-s*.6,1.74+f*.7,z,.14,.08,1.97,iron)
    }
    for(let k=4.96;k<H-.76;k+=2.72){
     let lit=rand()<.52;
     box(x-s*.42,k,z,.17,2,1.51,black);
     box(x-s*.52,k,z,.078,1.73,1.24,lit?0xffba68:0x536178,lit?.7:0);
     box(x-s*.58,k,z,.092,1.88,.085,black);box(x-s*.58,k+.26,z,.092,.075,1.38,black);
     box(x-s*.59,k-.98,z,.31,.093,1.66,snow);
     if(lit)for(let f of [-1,1])box(x-s*.571,k-.14,z+.505*f,.06,1.37,.19,0xa05938);
    }
   }
   for(let k=-6;k<=6;k++){
    let z=j+k*.536;
    rod([x-s*.62,3.42,z],[x-s*1.67,2.95,z],.265,k%2?0x7d263c:0xbd834c,0,0,.088);
    box(x-s*1.61,2.91,z,.16,.29,.531,k%2?0x7d263c:0xbd834c);
   }
   box(x-s*1.26,3.33,j,.71,.118,7.07,snow);
   for(let k=0;k<6;k++)ball(x-s*.78,.14,j+rand()*7.2-3.6,.24+.63*rand(),.12+.27*rand(),.75,snow,0,1);
  }
  for(let z of [-36,-24,-12,12,24,36]){
   let X=10.76*s;
   cyl(X,1.57,z,.084,3.3,black);cyl(X,.44,z,.18,.94,iron);
   for(let y of [.68,.91,2.6,3.13])cyl(X,y,z,.135,.093,gilt);
   cyl(X,3.57,z,.325,.8,windowLight,1,4);cyl(X,4.11,z,.467,.36,black,0,3);
   for(let u of [-1,1])box(X+.305*u,3.59,z,.044,.85,.047,black);
   cyl(X,3.12,z,.382,.15,iron);ball(X,4.33,z,.117,.18,.117,gilt);
  }
  for(let d of [-1,1]){
   neonSign(10.27*s,10.48*d,s*d>0?'ПОРТ':'БАР',s*d>0?0xffb14d:0xff666d);
   for(let j=0;j<3;j++){
    let X=(9.42+j*.89)*s,z=d*(20.54+j*.72),h=2.84+j*.93;
    cyl(X,.53,z,.18,1,0x582e2c);
    for(let k=0;k<4;k++){
     let w=(1-k*.177)*h*.286;
     cyl(X,.83+h*(.18+.204*k),z,w,h*.48,0x1f4946,0,3);
     cyl(X,1.03+h*(.18+.204*k),z,w*.86,h*.43,snow,0,3);
     for(let q=0;q<7;q++)ball(X+w*.83*cos(q*3.7),.76+h*(.204*k),z+w*.83*sin(q*3.7),.058,.064,.06,q%2?windowLight:0xff4943,1,1)
    }
    ball(X,h*1.02+.88,z,.136,.178,.14,windowLight,1,1)
   }
  }
 }
 for(let z of [-30,-17,-5,5,17,30]){
  let height=8.45+abs(z)*.041;
  wire([-12,height,z],[12,height,z],2.42,.041);
  for(let i=-16;i<=16;i++){
   let x=i*.719,y=height-2.42*cos(x*PI/24);
   box(x,y-.07,z,.045,.18,.052,black);
   ball(x,y-.218,z,.073,.102,.069,i%4===0?0xff6452:i%3===0?0x79ecdb:0xffdf8f,1,1)
  }
 }
 for(let s of [-1,1]){
  for(let i=-4;i<=4;i++){
   let z=s*(48+rand()*22),x=i*7.3+rand()*2,h=12+rand()*19;
   box(x,h/2,z,6,h,7,0x38354b,-1);
   for(let j=0;j<3;j++)box(x,h+j*1.54,z,5-j*1.23,1.8,5-j,0x383448);
   cyl(x,h+6.6,z,.43,5.3,0x453850,0,3);
   for(let v=-2;v<=2;v++){
    box(x+v*1.25,h/2,z-s*3.52,.245,h,.24,black);
    for(let j=5;j<h;j+=1.25)if(rand()<.43)box(x+v*1.12,j,z-s*3.73,.46,.65,.16,0xeab376,.56)
   }
  }
  for(let x of [-7,7]){
   let z=s*40;
   for(let j=0;j<4;j++)box(x,6.1+j*.82,z,5.3-.85*j,.94,1.91,wall);
   for(let j=-2;j<=2;j++)box(x+j*.57,6.49,z-s, .16,3.54-abs(j)*.57,.14,windowLight,.86)
  }
 }
 for(let s of [-1,1]){
  let z=1.35*s;
  for(let j=-1;j<=1;j++){
   let x=j*5.58;
   for(let i=0;i<20;i++){
    let a=i*PI/20,b=(i+1)*PI/20;
    rod([x+2.76*cos(a),7.74+sin(a),z],[x+2.76*cos(b),7.74+sin(b),z],.081,gilt,.34,0)
   }
  }
  for(let j of [-1,1]){
   beam([j*8.34,7.73,z],[j*11.25,4.36,z],.22,gilt);
   beam([j*8.34,7.73,z],[j*8.34,8.94,z],.16,black);
   box(j*2.55,9.52,z,.38,3.42,.35,gilt);
   cyl(j*2.55,11.67,z,.22,.85,0xf6c776,.85,3)
  }
 }

 cityWarp=false;streetFurniture();for(let p of stores)outfitter(p);
}

function battlePose(a,t){
 const s=a.swing;
 let guard=blocking(a,t)?clamp(min((t-a.guard+BLOCK+1)*.34,(a.guard-t)*.41),0,1):0;
 let limp=dizzy(a,t)?clamp(min((t-a.dazed+RIPOSTE+1)*.2,(a.dazed-t)*.12),0,1):0;
 let draw=0,hit=0,fly=0;
 if(s){
  const k=t-s.at;
  if(s.phase==='wind')draw=.23+.77*sin(PI*.5*clamp(k/CHARGE,0,1));
  if(s.phase==='jab'){draw=.32*(1-k/4);hit=Math.pow(k/4,2)}
  if(s.phase==='fly'){fly=1;draw=1-clamp(k/5,0,1);hit=.29+.71*clamp(k/6,0,1)}
  if(s.phase==='recover'){hit=s.heavy?1.15:1;hit*=.5+.5*cos(PI*clamp((k-2)/(s.heavy?17:9),0,1))}
 }
 let shock=clamp((a.flinch-t)/12,0,1);
 return {guard,limp,draw,hit,fly,active:!!(guard||limp||s),
  dip:-draw*.18-guard*.095-limp*(.24+.043*sin(t*.24))-.081*shock,
  tilt:hit*.23+fly*.14+guard*.14+limp*.32-draw*.13-shock*.295,
  twist:-draw*.17+limp*.183*sin(t*.191)+hit*.093,
  turn:draw*.56-hit*.47+limp*.19*sin(t*.17)}
}
function combatArms(a,B,S,R,P,pose,tick){
 const {guard,limp,draw,hit,fly}=pose,fire=a.type,accent=neon[a.t],coat=a.type===2?0x682658:a.type===3?0x236453:fire?0xd95219:0x148b8f;
 const f=aimDir(a.yaw,0);
 for(let d of [-1,1]){
  const side=fire?.379:.746,arm=fire?.147:.204,palm=fire?.193:.276;
  const shoulder=[side*d,fire?1.52:1.62,0];
  let elbow=[(side+.17)*d,1.22,.13],hand=[d*side,1.46,.65];
  if(guard){
   hand=[d*(side-(side+.36)*guard),1.43+.447*guard,.69+.16*d];
   elbow=[(side+.09-.235*guard)*d,1.19,.25+.32*guard];
  }else if(limp){
   let sway=sin(tick*.152+d*2);
   hand=[(side+.29)*d,.63,.03+.225*sway];
   elbow=[(side+.125)*d,1.11,-.18+.1*sway]
  }else if(d===1){
   elbow=[side+.17+.23*draw-.31*hit,1.23+.31*draw+.26*hit,.091-.47*draw+.78*hit];
   hand=[side+.1+.17*draw-(side-.04)*hit,1.42+.46*draw+.078*hit,.61-.58*draw+1.113*hit];
  }else{
   hand=[-side+.22+.14*draw,1.51+.18*draw-.375*hit,.68+.35*draw-.85*hit];
   elbow=[-side-.21,1.22,.21-.73*hit]
  }
  R(shoulder,elbow,arm,black,0,4);S(...elbow,arm*1.14,arm*1.14,arm*1.14,brass);
  const mid=k=>add(elbow,mul(sub(hand,elbow),k));
  R(elbow,hand,arm,iron,0,7);
  for(let i=0;i<3;i++)R(mid(.11+i*.201),mid(.306+i*.201),arm*1.27-i*.012,i===1?brass:coat,0,7);
  R(mid(.72),mid(.82),arm*1.29,guard?0x8ddfff:accent,1,1);
  B(...hand,2*palm,2*palm,2*palm,iron,0,7);
  for(let j=0;j<4;j++)B(hand[0]+palm*(j-1.5)*.49,hand[1]+.028,hand[2]+palm*.85,palm*.46,1.67*palm,.77*palm,j%2?brass:0xedab61,0,7);
  S(hand[0]-d*palm*.92,hand[1]-.05,hand[2]+palm*.3,palm*.41,palm*.58,palm*.69,brass);
  if(d===1&&draw>.08){
   const q=P(...hand);
   for(let j=0;j<3;j++)arcBand(q,f,palm+.085+draw*.18,0xffba39,.018+.022*draw,tick*.29+j*PI*2/3,6,1.13);
   if(draw>.55)for(let j=0;j<7;j++){
    let t=j*2.39+tick*.19;
    let u=add(q,[.53*sin(t),.51*cos(t),sin(t*3)*.295]);
    rod(u,add(u,mul(f,-.295*draw)),.028,white,1,3)
   }
  }
  if(fly){
   let p=P(...hand);
   rod(p,add(p,mul(f,-1.6)),.067,accent,1,3)
  }
 }
 if(guard){
  const g=add(pos(a,1.349),mul(f,.96)),c=a.guardWon?0xffdc70:0x76ecff,rad=1.19*guard;
  arcBand(g,f,rad,c,.058,.5236,6);
  for(let i=0;i<6;i++){
   let t=i*PI/3+tick*.051;
   arcBand(g,f,rad+.148,white,.022,t,4,.65);
   arcBand(g,f,rad*.81,c,.021,t,2,.61)
  }
  for(let d of [-1,1]){
   let k=mul(right(a.yaw),.66*d*guard);
   rod(add(add(g,k),[0,-.496,0]),add(sub(g,k),[0,.496,0]),.043,white,1,7)
  }
  arcBand(pos(a,.15),up,rad,c,.046,tick*.04,12)
 }
 if(limp){
  const g=pos(a,2.38),ax=unit([.16,1,.08]);
  for(let i=0;i<3;i++){
   let t=tick*.094+i*2*PI/3,r=.647;
   let p=add(g,[r*cos(t),.133*sin(3*t)+.079*i,r*sin(t)]);
   arcBand(g,ax,r,0xffc749,.026,-t+.14,6,1.11);
   for(let j=0;j<4;j++){
    let tip=j*PI*.5+.17*tick;
    rod(p,add(p,[.159*cos(tip),.195*sin(tip),.115*cos(tip)]),.062,j%2?0xffbd29:white,1,3)
   }
  }
 }
}

function rig(a,shift=0,pose=null){
 let r=right(a.yaw),f=aimDir(a.yaw,0),o=pos(a,shift);
 let tilt=(a.run>0?.36:0)+(a.launch?-.32:0)+(a.pull?-.21:0);
 let twist=a.punch>0?.44*sin(a.punch*PI/.47):0;
 if(pose){tilt+=pose.tilt;twist+=pose.twist}
 const rolling=a.roll>0,phase=rolling?1-a.roll/ROLL:0,turn=2*PI*(phase-.067*sin(PI*2*phase)),axis=right(a.moveYaw||0);
 const rot=v=>rolling?add(add(mul(v,cos(turn)),mul(cross(axis,v),sin(turn))),mul(axis,dot(axis,v)*(1-cos(turn)))):v;
 const R=rot(r),U=rot(up),F=rot(f);
 const tuck=rolling?sin(PI*phase)**.64:0;
 const pivot=1.172-tuck*.1;
 function P(x,y,z){
  if(pose?.turn&&y>1){
   let k=pose.turn*min(1,(y-1)*2.5),l=cos(k),m=sin(k);
   [x,z]=[x*l+z*m,-x*m+z*l]
  }
  if(rolling){y=pivot+(y-pivot)*(1-.392*tuck);z*=1-tuck*.23}
  z+=max(0,y-.61)*tilt; x+=max(0,y-1)*twist;
  let v=add(mul(R,x),add(mul(U,y-pivot),mul(F,z)));
  return [o[0]+v[0],o[1]+pivot+v[1]-.072*tuck,o[2]+v[2]]
 }
 return [
 (x,y,z,w,h,d,c,e=0,m=0)=>shape(m,P(x,y,z),mul(R,w*.5),mul(U,h*.5),mul(F,d*.5),c,e),
 (x,y,z,w,h,d,c,e=0)=>shape(2,P(x,y,z),mul(R,w),mul(U,h),mul(F,d),c,e),
 (a,b,w,c,e=0,m=1,d=w)=>rod(P(...a),P(...b),w,c,e,m,d),
 P
 ];
}

function hero(a,time,tick){
 const pose=battlePose(a,tick),fold=a.roll?0:(a.crouch||0),slide=a.slide>0,fast=a.rush||0,landing=a.land||0;
 const vault=a.climb?clamp((tick-a.climb.start)/22,0,1):0;
 const action=a.roll||a.air||a.climb;
 const shot=clamp(a.fire/HEROES[a.type].rate,0,1),flinch=clamp((a.flinch-tick)/12,0,1);
 pose.tilt+=slide?-.25:fold*.32+fast*.12+landing*.18+sin(PI*vault)*.34-shot*.079;
 pose.twist+=slide?.18:sin(a.step)*.043*fast+flinch*.123;
 pose.turn+=(slide?.43:0)+shot*.088;
 pose.dip-=fold*.568+landing*.18;
 if(action)pose.active=true;
 const fire=a.type!==0,walking=action||slide?0:min(a.walk*.19,1),step=sin(a.step)*walking;
 const bob=pose.dip+(a.run>0?-.2:0)+(a.punch>0?.154*sin(2*PI*a.punch/.47):0)+.035*sin(time*3.2)+.052*abs(step),accent=neon[a.t],coat=a.flare>tick?0xd89b67:a.type===2?0x682658:a.type===3?0x236453:fire?0xe94716:0x148b8f,edge=fire?0xfa8625:0x49bdbc;
 const [B,S,R,P]=rig(a,bob,pose),recoil=shot*shot*(fire?.182:.146),rel=a.reload?.44*sin(PI*a.reload/HEROES[a.type].reload):0;
 for(let s of [-1,1]){
  let x=(fire?.17:.285)*s,y=.41+(a.ground?max(0,s*step)*.19:s*.12),z=step*s*.35+pose.fly*.49*s;
  let knee=[x*1.14,y+.12,z*.7+.095],boot=[x*1.13,y-.25-bob,z];
  if(fold>0||landing>0){
   knee[1]+=fold*.322+landing*.055;knee[2]+=fold*.34+landing*.19;
   boot[2]=z+=fold*(s>0?-.29:.18);
  }
  if(slide){
   z=s>0?1.09:.48;boot=[x*1.41,.16-bob,z];knee=[x*1.7,(s>0?.294:.546)-bob,z*.56];
  }else if(a.roll){
   let f=sin(PI*a.roll/ROLL);
   knee=[x*1.28,.627+.35*f,.39*f];boot=[x,.155+.26*f,-.135*f];z=boot[2]
  }else if(!a.ground&&a.vy!==0){
   let lift=clamp(abs(a.vy)/9+.26,0,1);
   z=boot[2]=s*lift*.433;knee[1]+=.14*lift;knee[2]+=.182*lift;boot[1]+=.132*lift
  }
  R([x,.99,0],knee,fire?.14:.213,black);R(knee,boot,fire?.115:.183,steel);
  if(!fire)R(add(knee,[0,-.078,0]),boot,.211,coat,0,4);
  B(boot[0],max(.11,boot[1]-.02),z+.066,fire?.247:.44,.236,fire?.4:.52,black,0,7);
  B(boot[0],max(.058,boot[1]-.098),z+.076,fire?.272:.46,.077,fire?.43:.55,fire?orange:brass);
  S(...knee,fire?.141:.215,.171,fire?.147:.2,fire?iron:brass);
 }
 B(0,1.015,0,fire?.57:.94,.28,fire?.44:.68,iron,0,4);
 B(0,1.09,0,fire?.61:.98,.1,fire?.49:.72,brass,0,4);
 if(a.type>=2)regalia(a,B,S,R,P,pose,time,tick,step,rel,recoil);
 else if(!fire){
  S(0,1.45,0,.634,.55,.482,coat);B(0,1.73,0,1.11,.34,.82,coat,0,1);
  B(0,1.81,0,.98,.145,.92,brass,0,1);
  S(0,2.025,.038,.397,.38,.38,edge);
  B(0,2.374,.038,.36,.065,.37,brass,0,1);
  B(0,2.02,.327,.687,.314,.204,brass);B(0,2.02,.353,.625,.245,.21,black);
  B(0,2.025,.469,.52,.057,.03,0x55ffff,1);
  for(let s of [-1,1]){
   R([s*.343,2.015,0],[s*.425,2.015,0],.158,brass);
   R([s*.423,2.015,0],[s*.44,2.015,0],.102,iron);
   for(let j=0;j<5;j++)S(s*.342,1.91+j*.056,-.12,.025,.025,.025,cream);
   R([s*.43,1.79,-.23],[s*.576,1.59,-.48],.09,black);
   R([s*.576,1.59,-.48],[s*.445,1.27,-.53],.089,black);
   B(s*.44,1.455,-.416,.172,.685,.24,brass,0,4);
   S(s*.732,1.654,0,.375,.357,.413,coat);
   R([s*.725,1.65,0],[s*.91,1.65,0],.37,edge);
   R([s*.91,1.65,0],[s*.964,1.65,0],.322,brass);
   B(s*.735,1.83,-.102,.589,.33,.788,coat,0,7);
   for(let i=0;i<3;i++){
    B(s*(.55+i*.176),1.81,-.503,.127,.097,.068,i===1?brass:iron,0,7);
    R([s*(.55+i*.176),1.81,-.529],[s*(.55+i*.176),1.81,-.553],.026,cream,.2,4)
   }
   for(let k=0;k<4;k++)B(s*.429,1.256+k*.132,-.541,.182,.039,.096,k===0?accent:black,k===0?1:0,7);
   R([s*.18,2.242,-.27],[s*.23,1.873,-.293],.035,brass,0,7);
   if(!pose.active){
   R([s*.744,1.56,0],[s*.84,1.24,.148],.195,iron);
   S(s*.82,1.275,.12,.23,.23,.23,brass)}
   B(s*.75,1.69,-.39,.287,.066,.059,cream);
  }
  for(let [i,c] of [iron,brass,black,coat,accent,iron].entries()){
   R([0,1.485,-.32],[0,1.485,-.5-.032*i],[.43,.393,.34,.294,.237,.148][i],c,i===4?1:0);
  }
  for(let j=0;j<8;j++){
   let x=.361*sin(j*PI/4),y=1.485+.361*cos(j*PI/4);
   R([x,y,-.55],[x,y,-.59],.032,cream,0,4)
  }
  if(!pose.active)for(let [j,c] of [black,coat,brass,iron,brass,black,accent].entries()){
   let z=.05+j*.19-recoil+(a.plant>0?.28*sin(PI*a.plant/.34):0);
   R([.83,1.29+rel,z],[.83,1.29+rel,z+.195],[.26,.315,.32,.222,.227,.162,.116][j],c,j===6?1:0);
  }
  if(!pose.active){
  for(let v of [-1,1])R([.83+.18*v,1.29,.53],[.83+.18*v,1.29,1.01],.041,accent,1);
  let swing=a.punch>0?sin(PI*a.punch/.47):0, reach=a.hook?.p?1.04:0;
  let hand=[-.83+swing*.54,1.22+swing*1.08+reach*.22,.77+swing*.75+reach*.48];
  R([-.83,1.22,.13],hand,.234,coat);
  R([hand[0],hand[1],hand[2]-.16],hand,.294,brass);
  if(!a.hook)for(let v of [-1,1]){
   let mid=add(hand,[v*.245,swing*.33,.217]),tip=add(hand,[v*.068,swing*.51,.437-swing*.24]);
   R(add(hand,[v*.144,0,0]),mid,.087,brass,0,0);
   R(mid,tip,.105,cream,0,3)
  }
  }
  for(let j=0;j<3;j++){
   let q=time*(a.beam?11:1.4)+PI*2*j/3;
   R([.15*sin(q),1.485+.15*cos(q),-.663],[.222*sin(q),1.485+.222*cos(q),-.69],.033,white,.95,4)
  }
 }else{
  const face=0xc2734e,hair=0x9b221b;
  S(0,1.02,0,.305,.223,.227,iron);S(0,1.365,.04,.325,.378,.235,coat);
  B(0,1.606,.04,.603,.189,.58,edge,0,4);
  B(0,1.736,.039,.614,.215,.56,orange,0,5);
  S(0,1.881,.102,.22,.266,.214,face);S(0,1.983,.032,.249,.23,.24,hair);
  B(0,1.794,.269,.329,.177,.152,black,0,4);
  for(let s of [-1,1]){
   B(s*.087,1.925,.305,.107,.04,.035,black);B(s*.087,1.929,.323,.044,.024,.016,0xffb539,1);
   R([s*.132,1.783,.24],[s*.19,1.795,.341],.069,brass);
   R([0,2.109,-.025],[s*.224,1.829,-.006],.145,hair,0,3);
   R([s*.146,1.168,-.216],[s*.306,1.548,-.127],.046,black);
   B(s*.14,1.403,-.225,.218,.622,.237,black,0,1);
   B(s*.14,1.403,-.225,.231,.444,.244,brass,0,1);
   B(s*.14,1.403,-.225,.243,.215,.251,accent,1,1);
   S(s*.349,1.516,.035,.177,.194,.218,coat);
   B(s*.344,1.601,.017,.313,.178,.499,brass,0,7);
   for(let i=0;i<4;i++)B(s*.14,1.238+i*.107,-.347,.212,.033,.036,black,0,7);
   R([s*.26,1.633,-.104],[s*.204,1.58,-.313],.042,cream,0,4);
   R([s*.099,1.094,-.205],[s*.203,.706,-.414+.12*step],.073,brass,0,7,.035);
   if(!pose.active){
   let hand=[s*(.456+(a.fuse>0?.35:0)),1.345+rel+(a.spray>0?.31*sin(a.spray*PI/.44):0),a.run>0?-.6:s>0?.81-recoil:.42+step*.16],elbow=[s*.498,1.185,.127];
   R([s*.361,1.51,.055],elbow,.168,orange);R([s*.412,1.408,.079],[s*.434,1.36,.091],.172,cream);
   R(elbow,hand,.137,black);S(...hand,.146,.15,.142,brass);
   let p=P(...hand);
   for(let j=0;j<6;j++){
    let t=(time*2+j*.167)%1;
    ball(p[0]+.087*sin(j*4+time*11),p[1]+t*.39,p[2]+.08*cos(4*j),.063,.133,.067,j%2?0xffab13:0xff4320,1,1);
   }
   }
   R([s*.22,1.095,-.018],[s*.27,.645,-.395+.1*step],.144,coat,0,0,.042);
  }
  if(!a.run&&!pose.active)R([.46,1.36+rel,.66],[.46,1.36+rel,1.06-recoil],.091,black,0,4);
  R([0,2.1,-.068],[0,2.277,-.224],.09,brass);
  for(let i=0;i<6;i++){
   let x=(i-2.5)*.045,r=.12+.03*sin(i),swing=.16*sin(time*4+i*.44)+step*.18+(a.run>0?.32:0);
   let hairRoot=[0,2.217,-.159],b=[x+.047,2.38+sin(i)*.07,-.422],c=[x+swing,2.222+.09*sin(i),-.75],d=[x+swing*2+.16,1.83+sin(i)*.213+.11*sin(time*7),-.956];
   R(hairRoot,b,r,i%2?hair:orange,0,4);R(b,c,r,i%2?orange:hair,0,4);R(c,d,r,i%2?0xff7110:orange,.35,3);
  }
 }
 if(action){
  for(let d of [-1,1]){
   let x=d*(fire?.375:.707),elbow=[x*1.26,1.235,.32],hand=[x*.59,1.739,.485];
   if(a.air){elbow=[x*1.44,1.27,-.28];hand=[x*1.62,1.24,-.76]}
   if(a.climb){
    elbow=[x*1.18,1.54-vault*.86,.35];
    hand=[x,2.025-vault*1.79,.69-vault*.41]
   }
   let w=fire?.127:.21;
   R([x,1.547,0],elbow,w,iron,0,4);R(elbow,hand,w*1.19,coat,0,7);
   S(...elbow,w,w,w,brass);B(...hand,w*2.35,w*2.19,w*2.38,brass,0,7)
  }
 }else if(pose.active)combatArms(a,B,S,R,P,pose,tick);
}
function robot(m,time,tick){
 const shot=clamp(((m.kick||0)-tick)/12,0,1),flinch=clamp(((m.flinch||0)-tick)/11,0,1);
 let recoil=sin(shot*2.7)*shot,swivel=(m.id%2?1:-1)*recoil*.35;
 const cycle=sin(m.step),bob=.068*abs(cycle)*min(1,m.walk)+.028*sin(time*5+m.id)-flinch*.153;
 let [B,S,R]=rig(m,bob,{tilt:-recoil*.23-flinch*.37,turn:swivel,twist:sin(m.step)*.12}),col=m.flare>tick?0xffbe6a:teamColor[m.t],accent=neon[m.t],s=m.tank?1:.86;
 const gait=sin(m.step)*min(1,m.walk);
 for(let d of [-1,1]){
  let x=.209*d,z=gait*d*.267,y=.14+max(0,d*gait*.237)-bob;
  R([x,.55,0],[x,y,z],.081,black,0,4);
  B(x,y,z,.238,.195,.335,iron);
  R([d*.27,.77,0],[d*.382,.609,.18],.099,brass,0,4);
  let kick=(m.id%2?d>0:d<0)?recoil:0;
  B(d*.365,.648,.302-.181*kick,.173,.216,.446,black,0,7);
  R([.365*d,.693,.213],[.365*d,.693+.121*kick,.639-.19*kick],.092,brass,0,4);
  B(d*.327,.895,0,.197,.278,.537,iron,0,7);
  R([d*.27,1.02,-.209],[d*.31,1.194,-.263],.063,brass,0,4);
  R([d*.302,.87,-.261],[d*.302,.87,-.301],.046,cream,0,4);
  B(d*.365,.69+.121*kick,.646-.19*kick,.115,.143,.05,accent,1)
 }
 B(0,.63,0,.627*s,.422,.47,black,0,4);
 B(0,.834,0,.72*s,.471,.631*s,col,0,4);
 B(0,.875,.242*s,.512*s,.238,.174,black);
 B(0,.894,.34*s,.415*s,.093,.076,accent,1);
 B(0,.815,-.344*s,.405*s,.088,.058,accent,1);
 B(0,1.088,0,.807*s,.092,.742*s,iron,0,4);
 S(0,1.106,0,.33*s,.171,.29*s,col);
 if(m.tank){
  for(let i of [-1,1]){B(i*.397,.948,-.079,.229,.286,.512,col,0,7);B(i*.401,1.024,-.085,.249,.066,.562,brass,0,7)}
  B(0,1.256,-.061,.132,.153,.544,brass,0,7)
 }
 if(!m.tank){R([0,1.16,0],[.062,1.437,0],.023,black,0,4);S(.062,1.456,0,.055,.055,.055,accent,1)}
}
function flightPoint(b,k=0){
 const f=clamp(k,0,1);
 return add(add(b.o,mul(sub(b.p,b.o),f)),[0,.62*sin(PI*f),0])
}
function lighthouse(a,g,time){
 const {x,z,t}=a,c=teamColor[t],hot=neon[t],gold=0xffbd66,copper=0x9d542b,shell=0x243647;
 const l=a.lock,bolt=a.bolt,power=l?clamp((g.tick-l.at)/LOCK,0,1):0,kick=max(0,1-(g.tick-(a.lastShot??-200))/17);
 const [B,S,R,P]=rig(a),fwd=aimDir(a.yaw,0);
 if(a.hp)circle(x,.065,z,TOWER_RANGE,c,120,.041,2);
 for(let [y,r,h,k,m,e] of [[.18,2.1,.37,black,4],[.4,1.97,.14,copper,4],[.56,1.86,.19,steel,4],[.74,1.69,.2,brass,4],[1.84,1.58,2.23,shell,5],[2.84,1.26,.19,brass,4],[3.04,1.31,.21,black,4],[3.2,1.38,.08,hot,1,1],[3.39,1.51,.28,iron,4],[3.61,1.35,.17,brass,4]])cyl(x,y,z,r,h,k,e,m);
 for(let i=0;i<8;i++){
  let h=(i+.5)*PI/4;
  const A=(r,y)=>[x+sin(h)*r,y,z+cos(h)*r];
  rod(A(1.59,.48),A(1.12,2.84),.21,black,0,7,.16);
  rod(A(1.71,.56),A(1.24,2.83),.105,i%2?copper:brass,0,7,.16);
  rod(A(1.66,1.28),A(1.42,2.53),.035,hot,1,7,.056);
  rod(A(1.43,2.38),A(1.6,3.54),.185,brass,0,5);
  ball(...A(1.68,3.44),.073,.081,.073,cream,.32,1);
  for(let j=0;j<3;j++){
   let y=1.09+j*.55,r=1.42-.124*j;
   box(r*sin(i*PI/4),y,z+r*cos(i*PI/4),.53-.056*j,.26,.12,steel,0,i*PI/4);
  }
 }
 if(!a.hp)return;
 circle(x,.065,z,2.55,hot,48,.036,2);
 // A clockwork owl, articulated pinions and a floating iris.
 const lift=.085*sin(time*2.7)+power*.135-kick*.19;
 B(0,4.46+lift,-.21,2.44,1.95,1.85,shell,0,7);
 B(0,5.51+lift,-.2,2.69,1.44,1.92,copper,0,7);
 B(0,5.98+lift,-.13,2.82,1.43,1.89,iron,0,7);
 B(0,6.52+lift,0,2.31,.32,1.46,brass,0,7);
 for(let d of [-1,1]){
  const h=lift+5.97;
  R([.65*d,h+.25,.03],[1.63*d,h+1.32,-.32],.441,brass,0,3,.54);
  R([.96*d,h+.35,.03],[1.53*d,h+.98,.03],.225,hot,1,3);
  R([.54*d,h,.54],[.54*d,h,1.03],.565,brass,0,4);
  R([.54*d,h,.92],[.54*d,h,1.13],.466,black,0,4);
  R([.54*d,h,1.09],[.54*d,h,1.16],.327,c,.7);
  S(.54*d,h,1.14,.239,.21,.113,hot,1);
  S(.54*d,h,1.243,.079,.17,.047,white,1);
  R([.05*d,h+.055,1.23],[1.49*d,h+.72+power*.18,1.08],.127,gold,.17,7,.18);
  R([.15*d,h+.207,1.17],[1.32*d,h+.86+power*.18,.77],.113,copper,0,7,.11);
  R([.79*d,h-.15,.86],[1.24*d,h-.61,.67],.154,brass,0,3);
  const pivot=[d*1.27,h-1.09,-.24];
  R([d*.68,h-1.19,-.4],pivot,.386,iron,0,7);
  R([d*1.38,h-1.09,-.41],[d*1.38,h-1.09,.24],.42,brass,0,4);
  R([d*1.38,h-1.09,.21],[d*1.38,h-1.09,.31],.275,c,.65,4);
  for(let i=0;i<5;i++){
   let angle=1.3-i*.36-(1.14-i*.16)*(power*power+kick*.61)+.045*sin(time*2-i*.6);
   let tip=(len,w=0,o=0)=>[d*(1.46+sin(angle)*len+cos(angle)*w),h-1.12+cos(angle)*len-sin(angle)*w,-.46-.11*i+o];
   const L=1.35+i*.351;
   R(tip(.01),tip(L*.78),.265,black,0,7,.37);
   R(tip(.46,0,.19),tip(L),.23,i%2?brass:copper,0,5,.344);
   R(tip(L*.84,0,.19),tip(L+.4,-.115,.2),.225,gold,0,3,.31);
   R(tip(.64,0,.429),tip(L-.1,0,.395),.067,i%2?hot:c,power+.17,7,.108);
   R(tip(.52,.245,.224),tip(L*.85,.165,.22),.06,gold,0,7);
  }
  for(let i=0;i<3;i++)R([d*(.66+i*.21),3.97+lift,.46],[d*(.66+i*.21),3.57,.96],.12,gold,0,3)
 }
 R([0,6.07+lift,1.03],[0,5.39+lift,1.57],.266,gold,.18,3);
 R([0,6.79+lift,.17],[0,6.72+lift,.58],.18,hot,1,4);
 const h=4.83+lift*.43,recede=kick*kick*.47;
 for(let [j,col] of [copper,black,brass,iron,hot,black].entries()){
  let tip=.71+.139*j-recede;
  R([0,h,tip-.29],[0,h,tip],[1.04,.95,.817,.74,.64,.528][j],col,j===4?1:0,1)
 }
 let core=P(0,h,1.49-recede);
 for(let i=0;i<12;i++){
  let q=i*PI/6+time*.44+power*1.85-kick*.64;
  let A=(r,w,y)=>[r*sin(w),h+r*cos(w),y-recede];
  R(A(.87,q,1.06),A(.62-.22*power,q+.28,1.45),.10,i%3?brass:gold,0,7,.147);
  if(i%3===0)S(...A(.815,q,1.24),.076,.076,.076,hot,1);
  if(l)R(A(1.55-power*.94,q+power*4,1.92),A(1.26-power*.96,q+power*4,1.8),.032,white,1,3)
 }
 let w=.275+power*.295+.031*cos(time*6);
 ball(...core,w,w,w,hot,1);ball(...add(core,mul(fwd,.78*w)),w*.52,w*.52,w*.52,white,1);
 if(l||bolt){
  const pt=(l||bolt).p;
  circle(pt[0],.082,pt[2],2.22,hot,32,.039,2);
  if(l){
   circle(pt[0],.10,pt[2],max(.12,2.2*(1-power)),white,28,.041);
   let dir=sub(pt,core);
   for(let i=1;i<13;i++)rod(add(core,mul(dir,(i-.5)/13)),add(core,mul(dir,i/13)),.017+power*.012,hot,1,0)
  }else{
   let k=1-(bolt.land-g.tick)/BOLT,p=flightPoint(bolt,k),old=flightPoint(bolt,k-.28),v=unit(sub(bolt.p,bolt.o));
   rod(old,p,.19,hot,1,3);ball(...p,.322,.32,.32,white,1,1);
   arcBand(p,v,.41,hot,.055,0,9);
   arcBand(flightPoint(bolt,k-.09),v,.34,hot,.036,0,9)
  }
 }
 if(kick>0)arcBand(add(core,mul(fwd,1.37*(1-kick))),fwd,1.44-kick,white,.056*kick);
}

function kinetics(g,effects,time){
 for(let q of g.rounds||[]){
  let r=q.tank?.112:.082;
  rod(q.p,add(q.p,mul(q.d,-1.43)),r,neon[q.t],1,3);
  ball(...q.p,r,r,r,white,1,1)
 }
 for(let a of g.h)if(a.hp){
  const dir=aimDir(a.moveYaw,0),side=right(a.moveYaw);
  if(a.slide||a.air||a.roll||a.burst>3){
   const h=a.slide?.143:.85,k=a.slide?1.65:1;
   for(let j=0;j<8;j++){
    const u=(time*3+j*.227)%1,spread=(j%2?1:-1)*(.33+.044*j);
    let at=add(add(pos(a,h+(a.slide?.082:.57)*sin(2.42*j)),mul(side,spread)),mul(dir,-.57-u*1.83*k));
    const s=.044*(1-u);
    rod(at,add(at,mul(dir,-.89*k)),s,j%3?neon[a.t]:white,1,3);
    if(a.slide){
     at[1]=a.y+.127+.239*sin(PI*u);
     ball(...at,s*2.7,s*1.4,s*2.4,0xc0cfeb,.56,1)
    }
   }
  }
  if(a.beam?.live){
   let c=add(add(pos(a,1.399-low(a)),mul(right(a.yaw),.829)),mul(aimDir(a.yaw,a.pitch),1.324));
   for(let i=0;i<10;i++){
    let dir=unit([sin(i*2.4),cos(i*2.4),sin(i*3.46)]),u=(time*5+i*.63)%1;
    rod(add(c,mul(dir,.28+u*.44)),add(c,mul(dir,.35+u*.66)),.038*(1-u),white,1,3)
   }
  }
 }
 for(const {e,age,life} of effects){
  let [kind,p,t,yaw,strength,id]=e,u=clamp(age/life,0,1),k=1-u;
  if(kind==='ray'&&(strength==='gun'||strength==='fire')){
   let dir=unit(sub(t,p)),hot=strength==='fire',tint=hot?0xff6812:neon[yaw];
   for(let j=0;j<6;j++){
    let v=add(mul(dir,j===0?1.06:.63),[.276*sin(j*2.39),.265*cos(j*2.39),0]);
    rod(p,add(p,mul(v,k)),.119*k,j%2?white:tint,1,3)
   }
  }else if(kind==='scrap'||kind==='case'){
   let debris=kind==='scrap',count=debris?10:1;
   for(let j=0;j<count;j++){
    let a=yaw+(debris?sin(6+j*2.763)*1.944:1.75),v=debris?1.83+sin(j*3.67)*1.17:2.33;
    let vy=debris?2.88+1.79*cos(j*3.45):1.57;
    const floor=.08,r=debris?(j<2?.236:j<6?.137:.074):.041;
    const y0=max(.01,p[1]-floor-r),time0=(vy+sqrt(vy*vy+42*y0))/21;
    let h=y0+vy*age-10.5*age**2,spin=age;
    if(age>time0){
     let b=(age-time0),bounce=(21*time0-vy)*.39;
     h=max(0,b*bounce-10.5*b*b);spin=time0+min(b,bounce/10.5)*.49
    }
    const distance=v*(spin+.1),q=[p[0]+sin(a)*distance,floor+r+h,p[2]+cos(a)*distance];
    let axis=unit([sin(a+spin*9),sin(spin*14+j),cos(a+spin*8)]);
    const scale=r*min(1,k*4);
    let c=debris?[teamColor[t],brass,iron,steel,black][j%5]:brass;
    rod(add(q,mul(axis,-scale*1.29)),add(q,mul(axis,scale*1.29)),scale,c,.12,debris?j%2?7:4:1);
    if(debris&&j<3)ball(q[0],.059,q[2],r*1.31*k,.013,r*1.32*k,0x151d27,.42,1)
   }
  }else if(kind==='chip'||kind==='sparkHit'||kind==='pop'){
   let shot=kind==='pop',d=kind==='chip'?1.04:shot?.72:.58+.55*strength;
   for(let j=0;j<(shot?4:8);j++){
    let a=yaw+(shot?0:PI)+sin(j*5.79+1)*1.43;
    let v=unit([sin(a),cos(j*1.97)+.51,cos(a)]);
    let o=add(add(p,mul(v,(.19+sqrt(u)*.99)*d)),[0,-u*u*.64,0]);
    rod(o,add(o,mul(v,.43*k*d)),.039*k,shot?neon[t]:j%3?0xffbf4f:white,1,3)
   }
   if(u<.36)ball(...p,.163*k,.163*k,.163*k,white,1,1)
  }else if(['foot','roll','slide','land','rebound','double','vaultJump','edge','gust'].includes(kind)){
   const small=kind==='foot',aerial=['double','rebound','gust','vaultJump'].includes(kind),d=small?.412:kind==='land'?strength*1.64:1.07;
   if(aerial)arcBand(p,kind==='gust'?aimDir(yaw,0):up,.27+u*1.13,neon[t],.057*k,0,14);
   for(let j=0;j<(small?3:12);j++){
    let a=j*2.4+yaw,r=d*(.37+sqrt(u)*(.67+.46*cos(j*4))),h=sin(PI*u)*(.29+.15*sin(j))*d;
    let w=k*(small?.067:.153);
    ball(p[0]+r*cos(a),p[1]+h,p[2]+r*sin(a),w*1.45,w,w,small?0x9295a4:j%3?0xb2b9c3:0xf9dfaa,.29,1)
   }
  }else if(kind==='burst'||kind==='boom'){
   const d=kind==='burst'?min(7,yaw)*.65:yaw*.94;
   for(let j=0;j<12;j++){
    let q=j*2.4,r=d*sqrt(u)*(.77+.3*sin(7*j)),pt=add(p,[sin(q)*r,.16+sin(j*6.37)*u*2.1-u*u*.63,cos(q)*r]);
    const v=unit(sub(pt,p)),size=.084*d*k;
    rod(pt,add(pt,mul(v,size*5)),size*.49,j%3?0xffa535:white,1,3);
    if(u>.3&&j%2)ball(...pt,size*1.38,size*1.73,size*1.38,0x565467,.32,1)
   }
  }
 }
}

function fightEffects(effects){
 for(const {e,age,life} of effects){
  let [kind,p,t,k,heavy]=e,u=age/life,fade=1-u,color=neon[t];
  if(kind==='swing'){
   const fwd=aimDir(k,0),side=right(k),width=heavy?.101:.057;
   const point=(a,r)=>add(add(p,mul(fwd,cos(a)*r)),add(mul(side,sin(a)*r),[0,.12-.44*sin(a)+u*.27,0]));
   for(let j=0;j<3;j++){
    let r=(heavy?1.99:1.41)+u*.41+j*.113,angle=1.36-u*1.65-j*.18;
    for(let i=0;i<10;i++){
     let a=angle-i*.14;
     rod(point(a,r),point(a-.14,r),width*fade*(i+1)/11,j===0?white:j===1&&heavy?0xffab29:color,1,7)
    }
   }
  }else if(kind==='spring'){
   for(let i=0;i<10;i++){
    let dir=aimDir(k,0),r=.88+u*.44,angle=i*PI/5;
    let j=add(add(p,mul(right(k),r*cos(angle))),[0,r*sin(angle),0]);
    rod(add(j,mul(dir,u*3)),add(j,mul(dir,u*4-1.11)),.045*fade,i%3?color:white,1,3)
   }
   arcBand(p,aimDir(k,0),.44+u*1.25,white,.049*fade,0,14)
  }else if(['counter','impact','smash'].includes(kind)){
   const parry=kind==='counter',size=kind==='smash'?2.17:parry?1.93:k?1.43:.85;
   if(parry)color=0x6adeff;
   if(kind==='impact')color=k?0xff9517:0xffe57a;
   if(u<.5){
    let r=max(.018,(.5-u)*size*.58);
    ball(...p,r,r,r,white,1,1);
    arcBand(p,up,size*sqrt(u*2),color,.077*(1-2*u),0,18)
   }
   if(parry)arcBand(p,unit([1,1,.41]),.51+size*u,0xffdb52,.055*fade,0,14);
   for(let i=0;i<(parry?32:19);i++){
    let dir=unit([sin(i*2.39),cos(i*4.77)+.25,cos(i*2.39)]),d=size*(.43+.75*(i%7)/6);
    let at=add(add(p,mul(dir,d*sqrt(u+.01))),[0,-1.7*u*u,0]);
    rod(at,add(at,mul(dir,d*.37*fade)),.059*fade,i%3?color:white,1,3)
   }
  }else if(kind==='guard'){
   for(let j=0;j<3;j++)arcBand(p,up,1.56-.613*u,0x85ecff,.034*fade,j*PI*2/3+u*2,8,1.32)
  }
 }
}

function scene(g,c,me,effects,time){
 const hidden=g.h[1-me];
 if(hiddenFrom(g.h[me],hidden)){
  const h=g.h.slice();h[1-me]={...hidden,hp:0};
  g={...g,h}
 }
 kinetics(g,effects,time);fightEffects(effects);
 for(let a of g.b)lighthouse(a,g,time);
 for(let m of [...g.c,...g.h]){
  if(m.hp<=0||m.id===me&&c.k<1.46)continue;
  if(hiddenFrom(g.h[me],m))continue;
  if(m.hero)hero(m,time,g.tick);else if(m.summon)thrall(m,time,g.tick);else robot(m,time,g.tick);
  if(m.id!==me||m.shield>0)circle(m.x,m.y+.068,m.z,m.hero?.81:.47,neon[m.t],m.hero?24:12,.024,m.shield>0?1:2);
  if(m.burn>0)for(let j=0;j<9;j++){
   let f=(time*2+j*.111)%1;
   ball(m.x+.442*sin(j*4),m.y+.4+f*1.12,m.z+.45*cos(j*4),.069,.18,.069,j%2?0xff6810:0xffae24,1,1);
  }
 }
 spells5(g,time,me);magic(g,c,me,effects,time);
 for(let f of effects){
  let [mode,p,q,t,kind]=f.e,s=f.age/f.life;
  if(mode==='rite'){
   const k=t>=4&&t!==6?jade:orchid,R=t===6?7:t===7?3.5:1.3;
   circle(p[0],p[1]+.28*s,p[2],.1+R*s,k,24,.063*(1-s),1);
   for(let j=0;j<13;j++){
    let a=j*2.4+s*2,u=R*(.1+s)*.72;
    ball(p[0]+u*cos(a),p[1]+s*1.33+.27*sin(j),p[2]+u*sin(a),.059,.124*(1-s),.052,k,1,1)
   }
  }else if(mode==='ray'){
   let color=kind==='ghast'?jade:kind==='silk'?orchid:kind==='gold'?leafGold:kind==='fire'||kind==='orb'?0xff8a15:neon[t];
   let w=({ghast:.065,silk:.027,gold:.027,gun:.025,hook:.04,fire:.028,tower:.106,pellet:.022,laser:.84,meteor:1.04,orb:.14})[kind]*(1-.93*s);
   if(kind==='hook'){
    rod(p,q,w,black,0,4);
    let L=clamp(Math.floor(hypot(...sub(q,p))*4),3,95);
    for(let i=0;i<L;i++)ball(...add(p,mul(sub(q,p),i/L)),.067,.073,.065,brass,.55,1);
   }else{
    if(kind==='ghast'&&w>.012){
     rod(p,q,w*.57,color,1,1);rod(p,q,w*.23,white,1,1);
     let last=p;
     for(let j=1;j<=7;j++){
      const u=j/7,off=.088*sin(u*PI),v=add(add(p,mul(sub(q,p),u)),[sin(u*9+time*24)*off,cos(u*12+time*27)*off,0]);
      rod(last,v,.012,color,1,4);last=v
     }
    }else if(kind==='gun'||kind==='fire'||kind==='silk'){
     let v=sub(q,p),start=add(p,mul(v,max(0,s*1.48-.56))),end=add(p,mul(v,min(1,.46+s*3.21)));
     rod(start,end,w*1.29,color,1,4);rod(start,end,w*.65,white,1,4)
    }else rod(p,q,w,color,1,4);
    if(w>.04)rod(p,q,w*.56,white,1,4);
    ball(...q,w+.045,w+.045,w+.045,white,1,1);
   }
   let v=.129*(1-s);
   ball(...p,v,v,v,white,1,1);
  }else if(mode==='boom'||mode==='dash'){
   let radius=(t||1.7),color=kind?0xff6419:neon[q];
   if(mode==='boom'&&s<.74)circle(p[0],max(.11,p[1]-.65),p[2],radius*(s+.02),color,30,.09*(1-s));
   for(let j=0;j<24;j++){
    let a=j*4.05,r=radius*sqrt(s)*(.32+.68*(j%7)/6),size=(.164+radius*.046)*(1-s);
    let o=[p[0]+r*cos(a),p[1]+r*(.58+sin(j*3.18))*.95-3*s*s,p[2]+r*sin(a)];
    ball(...o,size,size*1.6,size,j%3?color:white,1,1);
   }
  }
 }
}
function arcBand(p,axis,r,tint,w,turn=0,steps=22,span=2*PI){
 if(r<.012||w<.001)return;
 let x=unit(cross(axis,abs(axis[1])>.86?axisZ:up)),y=unit(cross(axis,x));
 let at=t=>add(p,add(mul(x,r*cos(t)),mul(y,r*sin(t))));
 for(let i=0;i<steps;i++)rod(at(turn+i*span/steps),at(turn+(i+1)*span/steps),w,tint,1,0)
}
function magic(g,c,me,effects,time){
 const fire=0xff4a16,sun=0xffad25;
 for(let a of g.h){
  if(!a.hp)continue;
  const dir=aimDir(a.yaw,0),side=right(a.yaw),hot=neon[a.t];
  let p=pos(a,1);
  if(a.hook){
   let o=add(add(pos(a,1.41),mul(side,-.81)),mul(dir,.77)),v=sub(a.hook.p,o),l=hypot(...v),d=unit(v);
   let count=clamp(Math.round(l*5),2,90),end=a.hook.p;
   let A=unit(cross(d,up)),B=unit(cross(A,d));
   rod(o,end,.05,black,0,4);
   for(let j=0;j<count;j++){
    let m=add(o,mul(v,j/count)),ax=j%2?A:B;
    rod(add(m,mul(ax,-.087)),add(m,mul(ax,.087)),.043,j%5===0?hot:brass,j%5===0?1:.38,4)
   }
   for(let j of [-1,1]){
    let v=add(end,mul(A,.27*j));
    rod(add(end,mul(d,-.45)),v,.082,brass,.3,4);
    rod(v,add(end,mul(d,.23)),.104,white,.7,3)
   }
   ball(...end,.12,.12,.12,hot,1,1)
  }
  if(a.beam){
   let o=add(add(pos(a,1.56),mul(side,.69)),mul(dir,1.04)),b=a.beam,d=unit(sub(b.p,o));
   let force=clamp((5.82-b.d)/.82,.01,1);
   ball(...o,.37*force,.37*force,.37*force,white,1);
   for(let j=0;j<3;j++)arcBand(add(o,mul(d,j*.26)),d,(.52+sin(time*9+j)*.12)*force,hot,.039,time*6+j*2,16,PI*1.65);
   if(b.live){
    const l=hypot(...sub(b.p,o)),r=unit(cross(d,up)),u=cross(r,d);
    rod(o,b.p,.165,white,1,1);
    for(let k=0;k<3;k++){
     let prev=o;
     for(let j=1;j<=26;j++){
      let t=j/26,theta=time*11+k*2.094+t*13,w=.28+.12*sin(time*21+j);
      let pt=add(add(o,mul(d,l*t)),add(mul(r,cos(theta)*w),mul(u,sin(theta)*w)));
      rod(prev,pt,.052,k===2?white:hot,1,4);prev=pt;
     }
    }
    for(let j=0;j<4;j++)arcBand(add(o,mul(d,l*((time*1.6+j*.25)%1))),d,.62,hot,.03);
    for(let j=0;j<12;j++){
     let f=(time*2+j*.084)%1,v=add(b.p,[sin(j*3.1)*f*2.2,sin(f*PI)*1.8,cos(j*3.1)*f*2.2]);
     rod(v,add(v,[0,.19,.05]),.056,j%2?hot:white,1,3)
    }
   }
  }
  if(a.fuse>0){
   let fraction=a.fuse/3.25,r=a.ranks[3]===3?14:9;
   circle(a.x,a.y+.117,a.z,r,a.t===me?sun:0xff2420,74,.041,2);
   if(r*fraction>.14)circle(a.x,a.y+.154,a.z,r*fraction,fire,48,.048);
   for(let j=0;j<3;j++)arcBand(p,unit([sin(j*2.09+time*2),1.08,cos(j*2.09+time*2)]),1.16+.1*sin(time*14),j%2?fire:sun,.039,time*6+j*2,20,4.76);
  }
  if(a.run>0){
   for(let j=0;j<12;j++){
    let h=(time*3+j*.17)%1,o=add(add(p,mul(side,.55*sin(j*4))),mul(dir,-h*2.72));
    o[1]+=.76*cos(j*4);
    rod(o,add(o,mul(dir,.42)),.054,j%2?sun:fire,1,3)
   }
  }
 }
 for(let z of g.zones){
  let [x,y,d]=z.p,k=min(1,z.d*2+.01);
  for(let j=0;j<7;j++){
   let f=(time*3+j*.163+d*.1+5)%1,ox=x+sin(j*4+d)*1.56,oz=d+cos(j*4+x)*1.49;
   let tip=[ox+.14*sin(time*10+j),y+(.32+.87*f)*k,oz+.14];
   rod([ox,y,oz],tip,(.11+.19*(1-f))*k,j%3?fire:sun,1,3)
  }
 }
 for(let m of allUnits(g)){
  if(m.coat>0&&m.hp>0){
   for(let j=0;j<7;j++){
    let s=time*1.85+j*.9;
    ball(m.x+.55*sin(s),m.y+(m.hero?1.86:1.2)*(1-(time+j*.43)%1),m.z+.55*cos(s),.078,.156,.078,0xff9834,1,1)
   }
  }
  if(m.launch)arcBand(pos(m,.55),up,.56,white,.034,time*7,16,4.4);
 }
 for(let b of g.bombs){
  let p=add(b.p,[0,.97,.03]),amp=.23+.049*sin(25*time/(.52+b.d));
  ball(...p,.308,.308,.308,black);arcBand(p,up,.338,brass,.048);
  arcBand(p,axisZ,.34,b.d<1?0xff2e11:sun,.043,0,20,2*PI*max(.001,b.d/3.5));
  ball(p[0],p[1]+.28,p[2],amp*.68,amp*.68,amp*.68,0xff3312,1,1);
  if(b.d<.8)circle(p[0],.113,p[2],8,fire,42,.049,2)
 }
 for(let o of g.orbs){
  if(o.taken)continue;
  let col=o.t===me?0x5dffc0:o.air?0xff7c28:0xbbc5d3;
  let p=pos(o,.084*sin(time*5+o.id)),r=o.air?.33:.197;
  if(o.air&&o.age<.14)col=0x465964;
  ball(...p,r,r,r,col,1);
  arcBand(p,unit([.7*cos(time*4),1,.7*sin(time*4)]),r*1.48,col,.026);
  for(let j=0;j<3;j++){
   let v=time*4+j*2;
   let s=add(p,[r*.57*sin(v),-.02,r*.57*cos(v)]);
   rod(s,add(s,[.11*sin(v),-r*2.38,.13*cos(v)]),r*.31,col,1,3)
  }
  if(!o.air)circle(p[0],.115,p[2],.54,col,12,.028);
 }
 for(let f of effects){
  let [kind,o,t,n,k]=f.e,s=f.age/f.life;
  if(kind==='oil'){
   let d=n,side=unit(cross(up,d));
   for(let j=0;j<44;j++){
    let v=unit(add(add(d,mul(side,.922*(j/43-.5))),[0,.104*sin(j*7),0]));
    let l=min(s*29*(.61+.28*cos(j*4)),solid(o,v,19));
    let p=add(o,mul(v,l));p[1]-=.94*s*s;
    if(p[1]>.08)rod(p,add(p,mul(v,.16+.55*s)),(.053+.062*sin(j*4)**2)*(1-.68*s),j%3?sun:fire,1,3)
   }
  }
  if(kind==='punch'){
   let a=right(n),p=add(o,aimDir(n,0));
   for(let j=0;j<3;j++)arcBand(add(p,mul(a,(j-1)*.25)),a,1.32, j===1?white:neon[t],.057*(1-s),s*3.2-1.6,11,1.17)
  }
  if(kind==='burst'||kind==='ignite'||kind==='clank'){
   let r=(kind==='burst'?n:1.15)*(1-(1-s)**3),color=k==='blast'||kind==='ignite'?fire:k==='mine'?sun:neon[t];
   if(r>.04){
    arcBand([o[0],.139,o[2]],up,r,color,.14*(1-s),0,56);
    arcBand(o,up,r*.77,white,.063*(1-s),0,44);
   }
   for(let j=0;j<38;j++){
    let v=j*2.4,l=r*(.48+.38*sin(j*1.33)),h=(1.68+sin(j*3.03))*sin(s*PI);
    let p=add(o,[l*sin(v),h-s,l*cos(v)]);
    rod(p,add(p,[.09*sin(v),.49,.09*cos(v)]),.162*(1-s),j%3?color:white,1,3)
   }
  }
  if(kind==='soul'&&o===me){
   let a=g.h[me],p=add(n,mul(sub(pos(a,1.5),n),s));p[1]+=2.8*sin(s*PI);
   for(let j of [-1,0,1])ball(p[0]+j*sin(s*PI)*.22,p[1]+.12*j,p[2],.088,.11,.088,0x84ffb3,1,1)
  }
 }
 for(let i=0;i<245;i++){
  let h=1-(i*.66711+time*(.095+.031*sin(i)))%1;
  let p=[11.74*sin(i*1.141)+.86*sin(time+i),.29+h*11,39.4*cos(i*1.871)+sin(time*.61+i)];
  if(dot(sub(p,c.o),c.f)>1.75)ball(...p,.018,.025,.018,0xf0f6ff,.82,1)
 }
}

const aqua='#66f8ed',red='#ff7258',gold='#ffc451',ivory='#fff0ce',navy='#111b2bef';
const digits=n=>String(Math.floor(n)).padStart(2,'0');
// Навыки на телефоне крупнее; кнопки поверх них (touch.js) встают по тем же размерам
const TOUCH_CAST=1.4;
let castUnit=0;
function touchLayout(u){
 if(u===castUnit)return;
 castUnit=u;const s=$('touch').style;
 s.setProperty('--step',107*TOUCH_CAST*u+'px');s.setProperty('--castY',69*TOUCH_CAST*u+'px')
}
function hud(g,cam,me,now){
 let v=ctx,h=screenH,w=screenW,f=h/(cam.tan*2),cx=w/2,cy=h/2,u=clamp(min(h/905,w/1540),.42,2.15);
 v.clearRect(0,0,w,h);
 const player=g.h[me],enemy=g.h[1-me],stats=HEROES[player.type],homeColor=me?red:aqua,awayColor=me?aqua:red,team=t=>t?red:aqua;
 function text(s,x,y,size,color=ivory,align='center',face='Dock',border=0){
  v.font='700 '+(size>=10?Math.max(size,Math.min(16,11.8/u)):size)+'px '+face+',Arial,sans-serif';v.textAlign=align;v.textBaseline='middle';
  if(border){v.strokeStyle='#101624cf';v.lineWidth=border;v.lineJoin='round';v.strokeText(s,x,y)}
  v.fillStyle=color;v.fillText(s,x,y);
 }
 function rect(x,y,a,b,c){v.fillStyle=c;v.fillRect(x,y,a,b)}
 function cut(x,y,a,b,c,k=7){
  v.fillStyle=c;v.beginPath();v.moveTo(x+k,y);v.lineTo(x+a,y);v.lineTo(x+a,y+b-k);v.lineTo(x+a-k,y+b);v.lineTo(x,y+b);v.lineTo(x,y+k);v.fill()
 }
 function ln(x,y,tx,ty,col,width=1){v.beginPath();v.moveTo(x,y);v.lineTo(tx,ty);v.strokeStyle=col;v.lineWidth=width;v.stroke()}
 function disk(x,y,r,col){v.fillStyle=col;v.beginPath();v.arc(x,y,r,0,2*PI);v.fill()}
 function project(p){
  let a=sub(p,cam.o),z=dot(a,cam.f);
  return z>.12?[cx+dot(a,cam.r)*f/z,cy-dot(a,cam.u)*f/z,z]:null;
 }
 // Light halos are projected after the 3D pass and tested against cover.
 function halo(q,r,color,alpha=.28){
  let pt=project(q);if(!pt||pt[2]<1.9||pt[2]>53)return;
  let [x,y,z]=pt,R=min(h*.21,r*f/z);
  if(x<-R||y<-R||x>w+R||y>h+R)return;
  let d=sub(q,cam.o);
  if(solid(cam.o,unit(d),hypot(...d))<hypot(...d)-.4)return;
  const light=v.createRadialGradient(x,y,0,x,y,R);
  light.addColorStop(0,'rgba('+color+','+alpha+')');
  light.addColorStop(.38,'rgba('+color+','+alpha*.42+')');
  light.addColorStop(1,'rgba('+color+',0)');
  rect(x-R,y-R,2*R,2*R,light)
 }
 v.globalCompositeOperation='lighter';
 for(let b of g.b)if(b.hp){
  let color=b.t?'255,89,29':'63,243,255';
  halo(add(pos(b,4.87),mul(aimDir(b.yaw,0),1.6)),b.lock?2.36:1.36,color,b.lock?.53:.23);
  if(b.bolt)halo(flightPoint(b.bolt,1-(b.bolt.land-g.tick)/BOLT),1.68,color,.67);
 }
 for(let p of stores)halo(pos(p,2.24),1.62,'255,189,78',.23);
 for(let a of g.h)if(!hiddenFrom(player,a)&&blocking(a,g.tick))halo(add(pos(a,1.35),mul(aimDir(a.yaw,0),.91)),1.92,'67,206,255',.24);
 for(let ef of effects)if(ef.e[0]==='counter'||ef.e[0]==='impact'||ef.e[0]==='smash')
  halo(ef.e[1],1.9,ef.e[0]==='counter'?'97,212,255':'255,174,59',.53*(1-ef.age/ef.life));
 for(let i of [-1,1])for(let z of [-36,-24,-12,12,24,36])halo([bend(z)+(span(z)-1.2)*i,3.54,z],2.08,'255,140,51',.44);
 for(let o of g.orbs)if(!o.taken)halo(pos(o),o.air?1.13:.76,o.t===me?'70,255,170':o.air?'255,103,23':'170,188,216',.55);
 for(let a of g.h)if(a.hp&&!hiddenFrom(player,a)){
  if(a.beam){
   halo(a.beam.p,2.4,a.t?'255,78,42':'45,223,248',.6);
   halo(add(pos(a,1.66),mul(right(a.yaw),.81)),1.24,a.t?'255,78,42':'45,223,248',.32)
  }
  if(a.fuse>0||a.run>0||a.burn>0)halo(pos(a,1),2.6,'255,78,17',.25+.043*sin(now*24));
 }
 for(let b of g.bombs)halo(add(b.p,[0,1.16,0]),1.06,'255,65,21',.45+.16*cos(b.d*18));
 for(let ef of effects)if(ef.e[0]==='burst'||ef.e[0]==='boom')halo(ef.e[1],3.7,'255,164,50',.66*(1-ef.age/ef.life));
 v.globalCompositeOperation='source-over';
 if(pain>0||player.hp<player.max*.25){
  let vig=v.createRadialGradient(cx,cy,h*.34,cx,cy,h*1.05);vig.addColorStop(0,'#e3321400');vig.addColorStop(1,'rgba(239,47,19,'+max(pain,.32)+')');rect(0,0,w,h,vig);
 }
 for(let p of stores){
  let pt=project(pos(p,3.98));if(!pt||pt[2]>24||pt[2]<1.4)continue;
  text(p.t===me?'ЛАВКА   [ B ]':'ЧУЖАЯ ЛАВКА',pt[0],pt[1],19*u,gold,'center','Dock',4*u)
 }
 for(let a of [...g.c,...g.h,...g.b]){
  if(a.id===me||!a.hp||hiddenFrom(player,a))continue;
  if(!a.hero&&!a.tower&&a.hp===a.max&&a.summon!=='grave'&&dist(player,a)>13)continue;
  const p=project(pos(a,a.hero?2.89-low(a):a.tower?7.88:1.75));
  if(!p||p[2]>57||p[2]<1.9||p[0]<0||p[0]>w||p[1]<75*u)continue;
  let t=sub(pos(a,a.hero?1.95-low(a):a.tower?5:1.15),cam.o);
  if(solid(cam.o,unit(t),hypot(...t),a.tower?a.t:-1)<hypot(...t)-.08)continue;
  let [x,y,z]=p,d=u*(a.hero?118:a.tower?105:clamp(580/z,26,58)),r=u*(a.hero?8:a.tower?7:4);
  rect(x-d/2-2*u,y-2*u,d+4*u,r+4*u,navy);
  rect(x-d/2,y,d*a.hp/a.max,r,a.flare>g.tick?ivory:team(a.t));
  if(a.hero){
   for(let i=1;i<a.max/100;i++)rect(x-d/2+d*i*100/a.max,y,u,r,navy);
   disk(x-d/2-9*u,y+3*u,11*u,navy);text(a.level,x-d/2-9*u,y+3*u,13*u,ivory)
  }
  if(a.heat>0&&!a.burn){rect(x-d/2,y+r+3*u,d,4*u,navy);rect(x-d/2,y+r+3*u,d*a.heat,4*u,gold)}
  if(a.sleep>0||a.root>0||a.summon==='grave'){
   text(a.sleep>0?'СОН  '+a.sleep.toFixed(1):a.root>0?'КОРНИ':a.t===me?'ПОГОСТ  '+Math.ceil((a.end-g.tick)/60)+' с':'ТЯЖЁЛЫЙ Q  × '+a.hp,x,y-(a.hero?33:14)*u,14*u,gold,'center','Dock',3*u)
  }else if(a.hero&&(blocking(a,g.tick)||dizzy(a,g.tick)||a.swing&&a.swing.phase!=='recover')){
   let block=blocking(a,g.tick),down=dizzy(a,g.tick);
   let label=down?'ОГЛУШЕНИЕ  '+((a.dazed-g.tick)/60).toFixed(1):block?'БЛОК':a.swing.phase==='wind'?'ЗАМАХ':'УДАР';
   text(label,x,y-33*u,15*u,block?aqua:gold,'center','Dock',3*u)
  }else if(a.hero&&(a.coat>0||a.burn>0||a.fuse>0||a.stun>0)){
   let s=a.fuse>0?'ВСПЫШКА '+a.fuse.toFixed(1):a.stun>0?'ОГЛУШЕНИЕ':a.burn>0?'ГОРИТ '+a.burn.toFixed(1):'СМОЛА';
   text(s,x,y-33*u,14*u,gold,'center','Dock',3*u)
  }
  if(a.hero||a.tower)text(a.hero?HEROES[a.type].name.toUpperCase()+'   '+Math.ceil(a.hp):'СТРАЖ',x,y-13*u,15*u,ivory,'center','Dock',3*u);
 }
 for(let fl of feedback){
  let p=project(fl.pos);if(!p)continue;
  v.globalAlpha=clamp(2-fl.age*3.1,0,1);
  text(fl.n,p[0]+fl.offset*u,p[1]-(17+fl.age*75)*u,(fl.n>=60?27:18)*u,fl.n>=60?gold:ivory,'center','Dock',3*u)
 }
 v.globalAlpha=1;
 v.save();v.scale(u,u);
 let W=w/u,H=h/u,X=W*.5,Y=H*.5;
 let dark=v.createLinearGradient(0,0,0,136);dark.addColorStop(0,'#101523a6');dark.addColorStop(1,'#111a2500');rect(0,0,W,136,dark);
 let bottom=v.createLinearGradient(0,H,0,H-165);bottom.addColorStop(0,'#0e111ccc');bottom.addColorStop(1,'#10132400');rect(0,H-165,W,165,bottom);
 const paper='#ffe9b9',ink='#171920',mint='#85f8b6',rim='#bb975f',mutedInk='#abaaa2';
 const poly=(fill,...pts)=>{
  v.fillStyle=fill;v.beginPath();v.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)v.lineTo(pts[i],pts[i+1]);v.closePath();v.fill()
 };
 const gem=(x,y,r,k)=>poly(k,x-r,y,x,y-r,x+r,y,x,y+r);
 function medal(a,x,y,r){
  v.save();v.translate(x,y);v.scale(r/32,r/32);
  disk(0,0,33,ink);disk(0,0,31,team(a.t));disk(0,0,29,ink);
  v.beginPath();v.arc(0,0,27,0,PI*2);v.clip();
  if(a.type===2){
   disk(0,0,27,'#80308b');disk(0,-4,21,'#281a30');
   poly('#bb785a',-13,-8,14,-8,12,10,3,18,-9,12);
   poly(paper,-20,-9,0,-5,20,-9,12,4,0,7,-12,4);
   for(let j of [-1,1]){poly(ink,3*j,0,13*j,-4,10*j,2,4*j,3);disk(7*j,0,1.45,'#eb79ff')}
   poly('#c567db',-11,-9,-18,-29,-10,-21,-4,-27,-4,-16);gem(-11,-9,4,gold);
   poly('#773487',-24,8,0,19,24,8,22,28,-23,28);gem(0,20,5,gold)
  }else if(a.type===3){
   disk(0,0,27,'#145752');disk(0,4,19,ink);
   poly(rim,-21,-5,-10,-21,10,-21,21,-5);
   poly('#165756',-16,-5,-9,-18,9,-18,16,-5);
   for(let j=-1;j<2;j++)ln(j*6,-18,j*11,-5,gold,2);
   rect(-24,-6,48,3,gold);for(let j of [-1,1])gem(8*j,3,4,mint);
   for(let j=-2;j<3;j++)rect(j*5-1,9,2,11,rim);
   rect(-18,17,36,3,rim);gem(0,-21,5,gold)
  }else if(!a.type){
   disk(0,-6,26,'#18484d');
   disk(0,3,22,'#bb782f');disk(0,2,19,'#229597');
   poly('#63cbbe',-15,-7,-7,-17,7,-17,15,-7);
   rect(-6,-23,12,5,gold);
   for(let j of [-1,1]){disk(21*j,1,6,rim);disk(21*j,1,3,ink)}
   cut(-16,-6,32,14,ink,3);rect(-12,-1,24,3,aqua);rect(-17,12,34,8,ink);
   for(let j=-1;j<=1;j++)rect(j*5-1,12,2,6,gold);
   rect(-23,21,46,7,'#b37430')
  }else{
   disk(0,0,27,'#642b2a');
   poly('#eb5623',-21,5,-18,-22,-9,-14,2,-29,8,-17,19,-22,13,-11,25,5,11,22,-16,17);
   poly('#ffb235',-14,-7,-4,-20,-2,-10,11,-22,12,-7);
   poly('#ea9868',-14,-2,0,-13,15,-5,13,9,0,20,-13,8);
   for(let j of [-1,1]){
    poly(ink,j*2,2,j*16,-3,j*12,6,j*4,5);disk(j*8,2,2,gold)
   }
   poly(ink,-16,8,0,5,15,8,11,23,-12,22);
   poly('#fa5024',-26,12,0,20,24,11,24,26,0,33,-24,25);
  }
  v.restore()
 }
 const countSouls=n=>n>=1000?(n/1000).toFixed(1)+'k':n;
 // на узком телефоне счёт сдвигается влево, чтобы не уходить под верхние кнопки (touch.js)
 v.save();if(touch.on)v.translate(min(0,(touch.topLeft()-8)/u-X-303),0);
 for(let j=0;j<2;j++){
  const t=me^j,s=j?1:-1,b=g.b[t],a=g.h[t],c=team(t),center=X+s*191;
  const L=d=>X+s*d;
  poly('#171820f5',L(42),9,L(303),9,L(284),56,L(47),56);
  ln(L(69),10,L(303),10,c,2);
  ln(L(108),48,L(279),48,'#493f39',6);
  ln(L(108),48,L(108+171*b.hp/b.max),48,c,5);
  for(let k=1;k<5;k++)ln(L(108+k*34.2),45,L(108+k*34.2),51,ink,1.3);
  medal(a,L(106),34,25);
  text(a.kills,L(65),32,22,c);
  text(countSouls(a.souls),center+s*65,29,20,mint);
  text(HEROES[a.type].name.toUpperCase(),center-s*16,29,16,ivory);
  if(a.dead){disk(L(100),34,24,'#1c1415da');text(Math.ceil(a.dead),L(100),34,24,red)}
  else{disk(L(118),53,11,ink);text(a.level,L(118),53,14,gold)}
  text((j?'ИХ СТРАЖ  ':'НАШ СТРАЖ  ')+Math.ceil(b.hp),center+s*12,68,13,paper,'center','Dock',3)
 }
 poly(ink,X-54,0,X+54,0,X+43,51,X,66,X-43,51);
 ln(X-46,49,X,64,rim,1.7);ln(X,64,X+46,49,rim,1.7);
 text(digits(g.tick/3600)+':'+digits((g.tick/60)%60),X,26,27,paper);
 gem(X,58,4,gold);
 cut(X-68,66,136,23,'#0b141ee0',5);
 text('ВОЛНА '+g.wave+'   •   '+Math.ceil((WAVE-g.tick%WAVE)/60)+' с',X,77,15,paper);
 v.restore();
 const mobile=touch.on,rx=W-100,rz=mobile?100:H-100,scaleMap=2.14;
 disk(rx,rz,89,'#121820df');disk(rx,rz,86,rim);disk(rx,rz,84,'#171c24');
 for(let s of [-1,1])gem(rx+s*86,rz,4,paper);
 v.save();v.translate(rx,rz);v.scale(sign(me)*scaleMap,-sign(me)*scaleMap);
 for(let j=-36;j<36;j++){
  let a=bend(j),b=bend(j+1),f=span(j),k=span(j+1);
  poly('#3b424d',a-f,j,a+f,j,b+k,j+1.1,b-k,j+1.1);
  ln(a,j,b,j+1,'#858076',.56);
  for(let s of [-1,1])ln(a+f*s,j,b+k*s,j+1,'#918370',.51)
 }
 for(let [x,z,a,b] of blocks)rect(x-a,z-b,2*a,2*b,'#171a23');
 for(let p of stores){gem(p.x,p.z,2.77,gold);gem(p.x,p.z,1.15,ink)}
 for(let a of [...g.b,...g.c,...g.h]){
  if(a.hp<=0||hiddenFrom(player,a))continue;
  const c=team(a.t);
  if(a.tower){gem(a.x,a.z,4.24,ink);gem(a.x,a.z,3.54,c)}
  else if(a.hero){
   disk(a.x,a.z,3.31,ink);disk(a.x,a.z,2.52,c);
   if(a.id===me){
    v.save();v.translate(a.x,a.z);v.rotate(-yaw);
    poly('#fff5cc',0,6,-2,1,2,1);disk(0,0,1.29,ivory);v.restore()
   }
  }else disk(a.x,a.z,1.04,c)
 }
 v.restore();

 text(online?(hosted?'НАПРЯМУЮ  •  БОЙ СЧИТАЕШЬ ТЫ':(direct?'НАПРЯМУЮ  ':'ЧЕРЕЗ СЕРВЕР  ')+rtt+' мс'):practice?'ТРЕНИРОВКА':'ПРОТИВ БОТА',26,33,15,ivory,'left','Dock',2);
 if(!mobile)text('ESC  МЕНЮ     H  СЧЁТ',26,55,14,paper,'left','Dock',3);
 if(practice&&!mobile){
  text('T  СБРОС     N  '+(idleBot?'ЗАПУСТИТЬ БОТА':'СТОП-БОТ')+'     G  БЛОК',26,79,14,gold,'left','Dock',3)
 }
 if(!player.dead){
  let a=trace(g,player,yaw,pitch,.075,player.type===3?(owns(player,10)?21:17):player.type?34:(player.powerTime>0?64:32)+player.level*.48,zoom);
  onTarget=!!a.hit&&!a.hit.tower;
  let ret=a.hit?(a.hit.tower&&protectedBase(g,a.hit)?gold:awayColor):'#ffffff';
  for(let i=0;i<4;i++){
   let x=cos(PI*.5*i),y=sin(PI*.5*i),r=6+player.fire*30;
   ln(X+x*r,Y+y*r,X+x*(r+7),Y+y*(r+7),navy,4);
   ln(X+x*r,Y+y*r,X+x*(r+7),Y+y*(r+7),ret,2);
   if(hitTime>0){
    let d=10+hitTime*61;
    ln(X+(x+y)*d,Y+(y-x)*d,X+(x+y)*(d+7),Y+(y-x)*(d+7),critTime?red:ivory,critTime?4:2.6)
   }
  }
  disk(X,Y,3.2,navy);disk(X,Y,1.8,ret);
  const warnings=[];
  if(a.hit&&!a.hit.tower&&!player.swing&&!player.reload&&!blocking(player,g.tick)&&!dizzy(player,g.tick)){
   let meters=hypot(a.hit.x-player.x,a.hit.y-player.y,a.hit.z-player.z),pct=Math.round(100*falloff(player,meters));
   text(Math.round(meters)+' м   /   '+pct+'%',X,Y-29,15,pct<65?gold:ivory,'center','Dock',3)
  }
  if(a.hit&&a.hit.tower&&protectedBase(g,a.hit))warnings.push('БРОНЯ БАШНИ  •  ПОДВЕДИ КРИПОВ');
  if(player.sleep>0)warnings.push('СОН  '+player.sleep.toFixed(1));
  if(player.root>0)warnings.push('КОРНИ  '+player.root.toFixed(1));
  if(player.cloak>0)text((dist(player,enemy)>6?'В ТЕНИ  ':'ТЕБЯ ВИДЯТ  ')+player.cloak.toFixed(1),X,Y-64,17,'#fac1ff','center','Dock',4);
  if(player.dance>0)text('НА БИС  '+player.dance.toFixed(1),X,Y-64,17,'#fac1ff','center','Dock',4);
  if(player.type===2&&a.hit?.focusUntil>g.tick)text('ФОКУС  ×'+a.hit.focus,X,Y-48,15,'#fac1ff','center','Dock',3);
  if(player.type===3){
   const count=g.c.filter(m=>m.t===me&&m.summon==='skull').length;
   text('ЧЕРЕПА  '+count+'     ДЕСЯТИНА  '+(player.creditEnd>g.tick?player.credit:0),W-200,H-73,14,mint,'right','Dock',3)
  }
  const sentry=g.b[1-me];
  if(sentry.lock?.who===me||sentry.bolt?.who===me)warnings.push('СТРАЖ ЦЕЛИТСЯ   /   '+(mobile?'РЫВОК':'SHIFT'));
  else if(dist(player,sentry)<TOWER_RANGE&&protectedBase(g,sentry))warnings.push('ТЫ В ЗОНЕ ОГНЯ БАШНИ');
  if(player.coat>0)warnings.push('СМОЛА');
  if(player.burn>0)warnings.push('ГОРЕНИЕ');
  if(player.stun>0||player.pull||player.launch)warnings.push('ОГЛУШЕНИЕ');
  warnings.forEach((s,j)=>text(s,X,Y+68+j*21,16,gold,'center','Dock',4));
  if(player.reload>0){
   rect(X-49,Y-26,98,5,navy);rect(X-48,Y-25,96*(1-player.reload/stats.reload),3,ivory)
  }
 }
 const y=H-96,ghost=mint,owned=player.souls,rank=player.level,next=MILESTONES[rank],last=rank?MILESTONES[rank-1]:800;
 const health=player.hp/player.max;
 const hpTone=health<.27?'#ff785f':mint;
 v.save();if(mobile)v.translate(0,206-H); // на телефоне внизу слева джойстик, поэтому карточка героя вверху
 poly('#111a20f2',26,H-99,355,H-99,327,H-27,39,H-27);
 ln(55,H-99,355,H-99,rim,1.33);
 cut(99,H-139,202,36,'#13271fef',8);
 gem(121,H-121,10,mint);gem(121,H-120,5,'#144938');
 text(wallet(player),140,H-121,23,mint,'left');
 text('ДУШ',231,H-121,14,ghost);
 text('УР. '+rank,274,H-121,14,paper);
 rect(105,H-105,189,3,ink);rect(105,H-105,189*(next?clamp((owned-last)/(next-last),0,1):1),3,mint);
 text(stats.name.toUpperCase(),124,H-81,19,paper,'left');
 text(Math.ceil(player.hp)+' / '+player.max,329,H-81,19,hpTone,'right');
 rect(104,H-66,222,21,'#454341');
 rect(104,H-66,222*clamp(damageTrail/player.max,0,1),21,'#fca172');
 rect(104,H-66,222*health,21,hpTone);
 rect(104,H-66,222*health,4,'#ffffff60');
 for(let j=1;j<player.max/100;j++)rect(104+222*j*100/player.max,H-66,j%5===0?2:1,21,ink);
 medal(player,70,H-76,49);
 disk(74,H-32,17,ink);disk(74,H-32,14,rim);disk(74,H-32,12,ink);text(rank,74,H-33,16,paper);
 const here=inStore(player);
 if(!mobile){cut(23,H-139,73,28,here?'#eed39c':'#13232a',4);text('B  ЛАВКА',59,H-125,14,here?ink:gold)}
 else touch.hint(player.keys>0||player.ap>0,here);
 if(here)text('ЛАВКА РЯДОМ    •    '+(player.bag||[]).length+'/8',190,H-153,15,gold,'center','Dock',3);
 text('КРИПЫ  '+player.cs+'        СЧЁТ  '+player.kills+' / '+player.deaths,122,H-33,14,paper,'left');
 v.restore();
 if(!player.dead){
  let ammoX=X+70,ammoY=Y+7;
  text(player.slide?'∞':player.ammo,ammoX,ammoY,player.slide?29:22,player.slide?aqua:player.ammo<7?red:ivory,'center','Dock',3);
  text(player.reload?'R':'/ '+stats.mag,ammoX,ammoY+19,13,paper,'center','Dock',2);
  const windowOpen=player.roll>=3&&player.roll<=18;
  for(let i=0;i<cells(player);i++){
   let x=X-16*cells(player)+33*i,y=Y+27,amount=clamp(player.energy/CELL-i,0,1);
   poly(ink,x-3,y+8,x+1,y-2,x+33,y-2,x+29,y+8);
   if(amount>0)poly(lowStam?red:windowOpen?'#69ddff':amount>=1?paper:'#977d56',x,y+6,x+3,y,x+3+27*amount,y,x+27*amount,y+6)
  }
  let move=lowStam?'НЕТ СИЛ':windowOpen?'ПРОБЕЛ':player.slide?'СКОЛЬЖЕНИЕ':player.crouch>.68&&!player.roll?'ПРИСЕД':'';
  if(move)text(move,X,Y+46,13,lowStam?red:aqua,'center','Dock',3);
  if(pain>.05&&Number.isFinite(player.impactYaw)){
   let phi=yaw-player.impactYaw+PI*.5;
   v.strokeStyle='rgba(255,97,54,'+min(1,pain*1.6)+')';v.beginPath();
   v.arc(X,Y,99,phi-.31,phi+.31);v.lineWidth=5;v.stroke()
  }
 }

 earned.slice(-3).reverse().forEach((a,i)=>{
  v.globalAlpha=min(1,(1.6-a.age)*3);
  text('+'+a.num+(a.why==='deny'?'  ПЕРЕХВАТ':a.why==='confirm'?'  ЗАЩИТА':a.why==='melee'?'  УДАР':'  ДУШ'),41,y-85-23*i-13*a.age,18,a.why==='deny'?gold:ghost,'left','Dock',3)
 });
 v.globalAlpha=1;
 const ring=(x,y,r,p,col,sz,offset=-PI*.5)=>{
  if(p<=0)return;v.beginPath();v.arc(x,y,r,offset,offset+PI*2*p);v.strokeStyle=col;v.lineWidth=sz;v.stroke()
 };
 const icon=(n,x,y,col)=>{
  const path=(...a)=>{v.beginPath();v.moveTo(x+a[0],y+a[1]);for(let i=2;i<a.length;i+=2)v.lineTo(x+a[i],y+a[i+1]);v.lineWidth=2.8;v.strokeStyle=col;v.stroke()};
  const circle=(a,b,r)=>ring(x+a,y+b,r,1,col,2.7);
  v.lineJoin='round';v.lineCap='round';
  if(player.type===2){
   if(!n){path(-13,13,11,-11,15,-15,11,-4,-4,9,-6,6);path(-11,0,0,11);path(-14,-10,-6,-10,-13,-4,-5,-4)}
   if(n===1){path(-16,-9,0,-4,16,-9,12,4,6,9,0,4,-6,9,-12,4,-16,-9);path(-10,-1,-5,1);path(5,1,10,-1)}
   if(n===2){circle(0,0,10);circle(0,0,3);path(-15,0,-8,0);path(8,0,15,0);path(0,-15,0,-8);path(0,8,0,15)}
   if(n===3){for(let j of [-1,1]){path(j*4,11,j*3,2,j*12,-13,j*16,-9,j*8,5,j*9,13,j*4,11)}}
  }else if(player.type===3){
   if(!n){path(-12,4,-14,-6,-7,-13,7,-13,14,-6,12,4,7,6,6,13,-6,13,-7,6,-12,4);circle(-6,-2,2);circle(6,-2,2);path(0,8,0,13)}
   if(n===1){path(-9,13,-15,0,-10,0,-7,3,-8,-11,-4,-11,-2,-2,-2,-15,2,-15,3,-2,5,-11,9,-11,9,-1,12,-7,15,-6,9,13,-9,13)}
   if(n===2){path(-14,-8,-4,0,-14,8);path(14,-8,4,0,14,8);path(0,-15,0,-7);path(0,7,0,15);circle(0,0,3)}
   if(n===3){path(-15,14,15,14);path(-11,13,-11,-7,-5,-14,5,-14,11,-7,11,13);path(0,-7,0,6);path(-5,-2,5,-2)}
  }else if(!player.type){
   if(!n){path(-9,12,-14,-2,-12,-12,-7,-13,0,-15,9,-14,11,-4,15,-3,9,10,-9,12);path(-6,-12,-4,-4);path(1,-13,2,-5);path(11,-4,0,-3,-1,2,6,2)}
   if(n===1){circle(-2,3,11);path(2,-8,6,-13,10,-12,11,-15);path(-7,1,-4,-2);path(13,-6,16,-7);path(3,-15,2,-18)}
   if(n===2){circle(1,-12,4);path(1,-8,1,1,7,-1,10,5,7,12,-2,16,-10,11,-11,2,-6,6);path(-4,-5,6,-5)}
   if(n===3){path(-16,10,-5,1,15,-10,3,4,-12,14);path(-6,-10,4,11);path(-12,-7,-2,15);path(13,-16,15,-10,20,-7)}
  }else{
   if(n===0){path(-15,8,7,-16,15,-7,15,3,-15,11);path(-5,5,2,-1);circle(-7,-8,2);circle(9,12,2)}
   if(n===1){path(-15,-11,3,-11,-3,-1,14,-1,-1,14,1,5,-11,6,-6,-5,-16,-5);path(10,-11,16,-11)}
   if(n===2){path(-3,-16,4,-11,4,-3,9,-8,13,2,10,10,2,15,-7,13,-13,6,-12,-3,-8,1,-3,-9,-3,-16);path(-4,12,0,2,5,12)}
   if(n===3){circle(0,0,7);for(let i=0;i<8;i++){let dx=cos(i*PI/4),dy=sin(i*PI/4);path(dx*10,dy*10,dx*17,dy*17)}}
  }
 };
 v.save();if(mobile){v.translate(X,H);v.scale(TOUCH_CAST,TOUCH_CAST);v.translate(-X,-H);touchLayout(u)}
 poly('#16191edd',X-236,H-71,X-199,H-91,X+199,H-91,X+236,H-71,X+203,H-15,X-203,H-15);
 ln(X-207,H-16,X+207,H-16,rim,1.5);
 for(let s of [-1,1]){
  gem(X+s*225,H-62,8,rim);gem(X+s*225,H-62,4,ink)
 }
 for(let j=0;j<4;j++){
  const px=X+(j-1.5)*107,py=H-69,r=player.ranks[j],can=readyToBuy(player,j);
  const wait=player.stock[j]?player.gate[j]:player.cd[j],cd=max(.1,cooldown(player,j));
  const color=r<0?(can?gold:'#74777b'):j===3?gold:homeColor;
  disk(px,py,39,ink);disk(px,py,37,can?gold:rim);disk(px,py,35,r<0?'#181c24':j===3?'#5c3223':'#203838');
  ring(px,py,31,1,'#655943',1.8);
  ring(px,py,31,r<0?.001:1-clamp(wait/cd,0,1),color,2.6);
  if(wait>0){text(wait.toFixed(1),px,py-2,21,ivory)}
  else icon(j,px,py,r<0&&!can?'#646972':color);
  for(let i=0;i<3;i++)disk(px+(i-1)*11,py+23,3.37,i<r?gold:'#514f4d');
  gem(px-32,py-20,15,ink);text(j+1,px-32,py-21,16,ivory);
  if(can){disk(px+32,py-20,11,gold);text('+',px+32,py-21,19,navy)}
  else if(charges(player,j)>1){disk(px+32,py-20,11,ivory);text(player.stock[j],px+32,py-21,15,navy)}
  let name=stats.skills[j].toUpperCase();
  if(j===3&&r<0)name='3 800 ДУШ';
  if(player.type&&j===2&&r>=0)name+='';
  if(!mobile||j===3&&r<0)text(name,px,py+43,13.4,r<0&&!can?'#ada9a3':ivory)
 }
 let tip=player.keys?'ВЫБОР НАВЫКА   •   1–3':player.ap?'НАВЫКИ   •   '+player.ap+' ОУ':'НАВЫКИ';
 if(!mobile||player.keys){cut(X-120,H-143,240,26,'#151921ec');text((mobile?'':'TAB    ')+tip,X,H-130,15,player.keys||player.ap?gold:ivory)}
 v.restore();
 const isGuard=blocking(player,g.tick),stagger=dizzy(player,g.tick),ss=player.swing;
 let recharge=max(0,(player.guardNext-g.tick)/60),waitHit=max(0,(player.strikeNext-g.tick)/60);
 let stamina=ss?.phase==='wind'?clamp((g.tick-ss.start)/CHARGE,0,1):ss?.phase==='fly'?1:0;
 if(!player.dead){
  if(isGuard||stagger||stamina>0){
   let pct=stagger?(player.dazed-g.tick)/RIPOSTE:isGuard?(player.guard-g.tick)/BLOCK:stamina;
   ring(X,Y,34,1,navy,5);ring(X,Y,34,pct,stagger?gold:isGuard?aqua:'#ffb036',3.3);
   let label=stagger?'ОГЛУШЕНИЕ   '+(pct*2).toFixed(1):isGuard?(player.guardWon?'ОТБИТО':'БЛОК'):ss.phase==='fly'?'ВЫПАД':'ЗАМАХ';
   text(label,X,Y-48,16,stagger?gold:isGuard?aqua:ivory,'center','Dock',4)
  }
  if(practice&&g.sparAt&&g.tick<g.sparAt+32){
   const ready=g.tick>=g.sparAt;
   text(ready?guardLetter()+'    /    ПАРИРУЙ':'БОТ ГОТОВИТ УДАР',X,Y-106,18,ready?aqua:gold,'center','Dock',4)
  }
 }
 v.save();if(mobile)v.translate(0,285-H);
 if(recharge>0&&!isGuard){
  cut(W-338,H-55,132,27,'#0e1926dc',5);
  text(guardLetter()+'    БЛОК     '+recharge.toFixed(1),W-272,H-42,15,ivory);
  rect(W-333,H-31,122*(1-recharge/5),2,aqua)
 }
 if(!player.type&&player.ranks[1]>=0)text('МИНА  +'+(100*player.bonus).toFixed(1)+'%'+(mobile?'':'   /   СКМ НА СЕБЯ'),W-200,H-73,14,gold,'right','Dock',3);
 v.restore();
 if(player.type===1&&player.ranks[2]>=0&&enemy.heat>0&&!enemy.burn)ring(X,Y,23,enemy.heat,'#ffb343',3);
 if(player.fuse>0||player.beam||player.run>0){
  let s=player.fuse>0?'ВСПЫШКА  '+player.fuse.toFixed(1):player.run>0?'ФОРСАЖ  '+player.run.toFixed(1):player.beam.live?'ЛУЧ  '+player.beam.d.toFixed(1):'ЗАРЯДКА ЛУЧА';
  text(s,X,Y-65,17,gold,'center','Dock',3)
 }
 for(let b of g.bombs){
  let pt=b.id===me?[X,Y-92]:project(add(b.p,[0,1.78,0]));
  if(pt)text('МИНА  '+b.d.toFixed(1),pt[0]/(b.id===me?1:u),pt[1]/(b.id===me?1:u),17,b.d<1?red:gold,'center','Dock',4)
 }
 if(!count&&!player.dead){
  if(!player.type&&player.wind>0&&player.wind<.18)ring(X,Y,19,player.wind/.18,homeColor,2.5);
  if(player.shield>0)text('ЗАЩИТА  '+player.shield.toFixed(1),X,Y+94,15,homeColor,'center','Dock',3);
  if(player.burn>0)ring(X,Y,28,min(1,player.burn/3),'#ff6530',2);
 
  let orb=airTarget(g,player,yaw,pitch,zoom);
  if(orb)text(orb.t===me?'ЗАЩИТИТЬ':'ПЕРЕХВАТИТЬ',X,Y-35,15,orb.t===me?ghost:gold,'center','Dock',3)
 }
 if(player.hp<=0&&count<=0){
  const values=g.book[me].recap,labels=['Пули','Ближний бой','Способности','Крипы','Страж'];
  const dmg=values.reduce((sum,n)=>sum+n,0),rows=values.map((n,j)=>[j,n]).filter(z=>z[1]>0).sort((a,b)=>b[1]-a[1]);
  const top=Y-74-rows.length*12;
  cut(X-181,top,362,113+rows.length*28,'#0e151ef0',11);
  text('ВОЗРОЖДЕНИЕ ЧЕРЕЗ   '+Math.ceil(player.dead)+' с',X,top+28,25,ivory);
  text('УРОН ЗА ПОСЛЕДНИЕ 12 С    /    '+dmg,X,top+58,15,gold);
  for(let i=0;i<rows.length;i++){
   let yy=top+86+i*28,[k,n]=rows[i];
   text(labels[k],X-155,yy,16,paper,'left');
   rect(X-37,yy-3,131,6,'#38404c');rect(X-37,yy-3,131*n/dmg,6,[gold,red,'#d7b6ff',mint,aqua][k]);
   text(n,X+153,yy,16,ivory,'right')
  }
 }else if(count>0){
  cut(X-192,Y-57,384,114,navy,12);
  text(count>0?'ДО НАЧАЛА БОЯ':'ВОЗРОЖДЕНИЕ',X,Y-29,19,gold);
  text(count>0?Math.ceil(count/60):Math.ceil(player.dead)+' с',X,Y+15,46)
 }else if(messageTime>0){
  v.globalAlpha=min(1,messageTime*2);text(message,X,115,21,ivory,'center','Dock',4);v.globalAlpha=1
 }
 if(online&&playing&&!mobile&&!locked&&!fallback&&!paused&&!networkHold){
  cut(X-201,Y+106,402,48,navy);
  text('НАЖМИ НА ЭКРАН ДЛЯ УПРАВЛЕНИЯ',X,Y+129,20,gold)
 }
 if(pressed.has('KeyH')&&!paused){
  const d=min(430,W*.45),top=Y-139;
  cut(X-d,top,d*2,278,'#09131cf5',14);
  text('СВОДКА ДУЭЛИ',X,top+29,24,paper);
  for(let t=0;t<2;t++){
   const h=g.h[t],xx=X+(t?1:-1)*d*.48;
   text(HEROES[h.type].name.toUpperCase()+(t===me?'   /   ТЫ':''),xx,top+68,23,team(t));
   text(SIDES[t].toUpperCase()+'     •     УР. '+h.level,xx,top+94,15,paper);
   text('УБИЙСТВА  '+h.kills+'      СМЕРТИ  '+h.deaths+'      КРИПЫ  '+h.cs,xx,top+124,17,ivory);
   text(h.souls+' ДУШ     •     УРОН ПО ГЕРОЮ  '+Math.round(g.book[t].duel),xx,top+151,16,mint);
   for(let j=0;j<4;j++)text(h.bag.slice(j*2,j*2+2).map(id=>goods[id]?.name||'').join('    /    '),xx,top+179+j*22,15,paper)
  }
  ln(X,top+56,X,top+256,'#b1916066',1)
 }
 v.restore();
}

// Два вида связи. Через сервер: бой считает api/vibelock.js. Напрямую (WebRTC): сервер только знакомит игроков,
// бой считает вкладка ведущего (hosted), лимит Cloudflare почти не тратится. Не вышло напрямую — играем через сервер.
//   signal — соединение с сервером комнат, transport — прямое соединение, line — попытка его установить,
//   quiet — бой на паузе, а сервер нужен только чтобы снова найти друг друга
let signal=null,line=null,hosted=null,direct=false,quiet=false,slot=0,lastRoom=null,rejoinTimer=0,lineWatch=0,viaServer=false;
let wireSend=null,transport=null,pingTimer=0,netTicket=0,rtt=0,roomInfo=null,latest=null;
let networkHold=false,reconnectTimer=0,netRound=0,returning=false,finalScreen=false,peerGone=false;
// Комната — код в адресе страницы: ?room=… Открыл ссылку друга и попал к нему.
const ROOM=/^[a-z0-9]{10}$/;
const roomCode=()=>{const code=new URLSearchParams(location.search).get('room')||'';return ROOM.test(code)?code:''};
let inRoom=false;
function setRoom(code){
 const u=new URL(location.href);
 if(code)u.searchParams.set('room',code);else u.searchParams.delete('room');
 history.replaceState(null,'',u);
 $('netname').textContent=code?'Войти в комнату':'По сети';$('net').classList.toggle('highlight',!!code)
}
function linkLost(){
 if(finalScreen){
  peerGone=true;
  const again=$('again');if(again){again.disabled=true;again.textContent='Соперник вышел'}
  disconnect();return
 }
 failed('Соперник покинул комнату.')
}
function held(waiting,label){
 networkHold=waiting;$('netpause').hidden=!waiting;
 if(waiting){
  resetKeys();$('netnote').textContent=label||'Ждём соперника. Матч приостановлен на время переподключения.'
 }
}
function disconnect(){
 netTicket++;
 clearInterval(pingTimer);clearTimeout(reconnectTimer);
 wireSend=null;latest=null;roomInfo=null;rtt=0;returning=false;netRound=0;held(false);
 clearTimeout(rejoinTimer);clearInterval(lineWatch);
 dropLine();stopHosted();closeSignal();
 direct=quiet=false;lastRoom=null;
 if(transport)transport.close();
 transport=null;
}
function failed(reason){
 disconnect();resetView();
 panel('Соединение прервано','<p id="reason"></p>'+btn('out','В меню','main'));
 $('reason').textContent=reason;
 $('out').onclick=home
}
function lobby(info){
 const n=me?info.other:info.type,enemy=me?info.type:info.other;
 if(!HEROES[n]||!HEROES[enemy]||!Array.isArray(info.ready)||!Array.isArray(info.present))return;
 if(finalScreen)resetView();
 roomInfo=info;choose(n);
 let here=info.ready[me],there=info.ready[1-me],both=info.present[1-me],rivalHere=info.inside?.[1-me]!==false;
 const playerCard=(side,k,ready,present)=>'<div class="fighter" style="--hue:'+FLAG[side]+'"><div class="miniFace face'+k+'"></div><div><small>'+SIDES[side]+'</small><h3>'+(present?HEROES[k].name:'Свободно')+'</h3><span>'+(present?(ready?'Готов':side===me?'Ты':rivalHere?'Выбирает героя':'Смотрит итоги'):'Ждём друга')+'</span></div></div>';
 const links=!both?'<div class="copyRow"><input id="roomlink" readonly aria-label="Ссылка на комнату">'+btn('copyroom','Копировать')+'</div><small>Отправь ссылку другу. Он откроет её в браузере и попадёт в эту комнату.</small>'+btn('via','Связь: '+(viaServer?'через сервер':'напрямую'))+'<small>Напрямую задержка меньше, но соперник может узнать твой IP. Через сервер IP не виден.</small>':'';
 const linking=line?.state==='try';
 $('dialog').classList.add('foyer');
 panel(info.round?'Реванш':'Сетевая дуэль','<div class="fighters">'+playerCard(me,n,here,true)+playerCard(1-me,enemy,there,both)+'</div><div class="squad">'+HEROES.map((h,k)=>'<button id="peer'+k+'" class="portrait face'+k+'" aria-pressed="'+(k===n)+'" type="button"><span>'+h.name+'</span></button>').join('')+'</div>'+links+'<small id="netstate">'+(here?'Ждём соперника. Смена героя отменит готовность.':linking?'Проверяем прямое соединение…':both?'Выбери героя и подтверди готовность. '+(direct?'Игра напрямую'+(hosted?': бой считает твой компьютер, не закрывай вкладку.':'.'):'Игра через сервер. '+whyText()):'Комната открыта. Ждём друга.')+'</small><div class="pair">'+btn('out','Выйти из комнаты')+btn('accept',here?'Отменить готовность':'Готов к бою','main')+'</div>');
 for(let k=0;k<4;k++)$('peer'+k).onclick=()=>{
  if(k===n)return;
  if(here)wireSend?.({op:'cancel'});
  wireSend?.({op:'pick',type:k})
 };
 $('out').onclick=home;
 $('accept').disabled=linking;
 $('accept').onclick=()=>{
  if(here){wireSend?.({op:'cancel'});return}
  if(!ensureGame())return;
  touch.fullscreen();audioOn();touch.gate(()=>{if(roomInfo&&!playing)wireSend?.({op:'ready'})})
 };
 if(links){
  $('via').onclick=()=>{viaServer=!viaServer;keepPrefs();lobby(info)};
  const box=$('roomlink');box.value=location.href;box.onfocus=()=>box.select();
  $('copyroom').onclick=async()=>{
   try{await navigator.clipboard.writeText(box.value);note('Ссылка скопирована')}
   catch{
    box.focus();box.select();
    let ok=false;try{ok=document.execCommand('copy')}catch{}
    note(ok?'Ссылка скопирована':'Нажми Ctrl+C, чтобы скопировать ссылку')
   }
  }
 }
}
function fromNetwork(m){
 if(!m)return;
 if(m.op==='left'){linkLost();return}
 if(m.op==='reject'){failed('Места в дуэли заняты. Проверь ссылку и закрой лишнюю вкладку с игрой.');return}
 if(m.op==='taken'){failed('Комната открыта в другой вкладке. Играй там.');return}
 if(m.op==='idle'){failed('Комната закрылась: 15 минут без боя.');return}
 if(m.op==='pong'){rtt=clamp(Math.round(performance.now()-m.ts),0,9999);return}
 if(m.op==='id'){me=m.t;return}
 if(m.op==='room'){
  // посреди боя сюда попадаем, только если комната на сервере перезапустилась: матч потерян, но оба снова в лобби
  if(playing){resetView();lobby(m);note('Сервер перезапустился, бой сброшен. Начните заново.');return}
  lobby(m);return
 }
 if(m.op==='invite'){
  if(finalScreen&&$('again'))$('again').textContent='Принять реванш';
  return
 }
 if(m.op==='pause'){held(m.waiting);return}
 if(m.op==='bought'){
  if(m.ok)chime();else if(shopping){notice='Покупка не прошла. Проверь баланс и расстояние до лавки.';paintMarket()}
  return
 }
 if(m.op==='start'){
  latest=null;netRound=m.round;
  if(m.resume){returning=true;if(playing)return}
  if(!HEROES[m.type]||!HEROES[m.other])return;
  begin(m.type,true,m.other);
  if(playing&&!m.resume){
   statHero();
   if(me===0){stat(direct?'net_direct':'net_server');if(!direct)stat('why_'+(why||'none'))}
  }
  return
 }
 if(m.op!=='state'||!playing||!online||m.round!==netRound)return;
 let prev=game;
 game=m.g;count=m.wait;
 if(returning||prev&&prev.h[me].hp<=0&&game.h[me].hp>0){recenter();returning=false}
 if(prev&&game.tick!==prev.tick)latest={prev,at:performance.now()};
 if(prev&&!direct&&me===0&&Math.floor(game.tick/3600)>Math.floor(prev.tick/3600))stat('server_min');
 processFx(game.fx);game.fx=[];
 if(game.win!==-1)conclude()
}
function pingLoop(){
 clearInterval(pingTimer);
 pingTimer=setInterval(()=>{if(wireSend)wireSend({op:'ping',ts:performance.now()})},1800)
}
let onTarget=false;
const touch=setupTouch({
 look:(dx,dy)=>{if(playing&&!paused){const k=onTarget?.6:1;rotate(dx*k,dy*k)}}, // на цели прицел чуть «прилипает»: пальцем точно вести труднее
 fire:on=>{if(!playing||paused)return;firing=on;if(on){one.tap=true;audioOn()}},
 aim:()=>aiming=!aiming,
 swapped:()=>leftGuard
});
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
const NO_LINK='Нет связи с сервером комнат. Проверь интернет. Если он работает, помешать мог провайдер: попробуй с VPN.';
const CHOKED='Данные от сервера не доходят. Похоже, провайдер режет соединение: попробуй с VPN или из другой сети.';
function closeSignal(){const s=signal;signal=null;s?.ws.close()}
function connectRoom(code){
 let ticket=netTicket,cutoff=0,stalls=0;
 const name=NS+'vibelock:'+code;
 let sid='';
 try{sid=sessionStorage.getItem(name)||''}catch{}
 if(!/^[a-f0-9]{32}$/.test(sid)){
  sid=hex(16);
  try{sessionStorage.setItem(name,sid)}catch{}
 }
 inRoom=true;
 if(!quiet){panel('Сетевая дуэль','<p id="netstate">Подключаемся к комнате…</p>'+btn('out','Отмена','back'));$('out').onclick=home}
 function join(){
  if(ticket!==netTicket)return;
  const ws=new WebSocket(API_URL.replace(/^http/,'ws')+'/vibelock/'+code),opened=performance.now();
  let heard=opened,got=0,watch=0,over=false;
  const mine=()=>ticket===netTicket&&signal?.ws===ws;
  const post=m=>{
   if(ws.readyState!==1||m.op==='input'&&ws.bufferedAmount>=48000)return;
   ws.send(JSON.stringify(m.op==='ping'?{...m,got}:m)) // got — сколько сообщений дошло, по нему сервер видит затор
  };
  signal={ws,post};
  const lost=()=>{
   if(over)return;
   over=true;clearInterval(watch);
   if(!mine())return;
   signal=null;ws.close();
   if(quiet){dropLine();lastRoom=null;reconnectTimer=setTimeout(join,900);return} // сроки ожидания — в directLost
   wireSend=null;
   if(finalScreen){linkLost();return}
   if(stalls>=3){failed(CHOKED);return}
   if(!playing){failed(NO_LINK);return}
   if(!cutoff)cutoff=performance.now()+28900;
   if(performance.now()>cutoff){failed('Сервер не ответил за время переподключения.');return}
   held(true,'Связь потеряна. Возвращаемся в матч…');
   reconnectTimer=setTimeout(join,900)
  };
  // соединение может «висеть» открытым, хотя данные уже не идут
  watch=setInterval(()=>{
   const now=performance.now();
   if(!playing||quiet||document.hidden){heard=now;return} // в свёрнутой вкладке таймеры спят, это не обрыв
   if(now-opened>30000)stalls=0;
   if(now-heard>6000){stalls++;lost()}
  },1000);
  ws.onopen=()=>{
   if(!mine()){ws.close();return}
   if(!quiet){wireSend=post;pingLoop()}
   post({op:'join',version:6,session:sid,type:chosen})
  };
  ws.onmessage=e=>{
   if(!mine())return;
   heard=performance.now();got++;
   const m=JSON.parse(e.data);
   if(m.op==='id')cutoff=0;
   fromServer(m)
  };
  ws.onerror=()=>{};
  ws.onclose=lost
 }
 join()
}
function fromServer(m){
 if(m.op==='rtc'){lineMessage(m.d).catch(()=>lineFail(line));return}
 if(m.op==='id'){slot=m.t;if(!quiet)me=slot;return}
 if(m.op==='room'){
  lastRoom=m;
  const both=!!m.present[1-slot];
  if(!both&&line?.synced)return; // соперник уже перешёл на прямую связь и вышел с сервера, ждём его ответа там
  if(!both)dropLine();else if(!line)openLine()
 }
 if(quiet){if(m.op==='reject'&&!hosted)failed('Место в комнате заняли. Бой сброшен.');return}
 fromNetwork(m)
}

// ---------- прямое соединение ----------
const LINE_WAIT=7000,HOLD=30000;
// Почему не вышло напрямую: показываем игроку и пишем коротким кодом в лог сервера. Адреса никуда не уходят, только виды связи:
// host — локальный адрес, srflx — внешний, узнанный через STUN.
let why='';
const WHY={
 self:'у тебя выбрано «через сервер» или твой браузер не умеет соединяться напрямую.',
 peer:'соперник выбрал «через сервер» или его браузер не умеет соединяться напрямую.',
 silent:'соперник не ответил. Похоже, у него открыта старая версия страницы: пусть обновит её.',
 stun:'твоя сеть не дала узнать внешний адрес. Обычно так бывает из-за VPN или блокировки у провайдера.',
 peerstun:'сеть соперника не дала узнать внешний адрес. Обычно так бывает из-за VPN или блокировки у провайдера.',
 nat:'сети не пропустили друг друга. Так бывает с VPN, мобильным интернетом и строгим роутером.',
 slow:'соединение не успело установиться за 7 секунд.'
};
function reason(l){
 if(!canDirect())return 'self';
 if(!l.got)return 'silent';
 if(!l.got.can)return 'peer';
 if(!l.my.has('srflx'))return 'stun';
 if(!l.his.has('srflx'))return 'peerstun';
 return ['failed','checking','disconnected'].includes(l.pc?.iceConnectionState)?'nat':'slow'
}
const whyText=()=>why?'Напрямую не вышло: '+WHY[why]:'';
const relay=d=>signal?.post({op:'rtc',d});
const canDirect=()=>!viaServer&&!!window.RTCPeerConnection;
function openLine(){
 const l=line={state:'try',pc:null,ch:null,host:false,hi:false,synced:false,queue:[],my:new Set(),his:new Set(),got:null,since:performance.now()};
 why='';
 l.timer=setTimeout(()=>lineFail(l),LINE_WAIT);
 relay({k:'hi',hosting:!!hosted?.r.active(),can:canDirect()})
}
function dropLine(){
 const l=line;if(!l)return;
 line=null;l.state='off';clearTimeout(l.timer);l.pc?.close()
}
function lineFail(l,tell=true){
 if(!l||l!==line||l.state!=='try')return;
 why=reason(l);
 l.state='off';clearTimeout(l.timer);
 if(tell)relay({k:'no',why,my:[...l.my].join('+'),his:[...l.his].join('+'),ice:l.pc?.iceConnectionState||'',ms:Math.round(performance.now()-l.since)});
 l.pc?.close();
 if(!lastRoom?.present[1-slot])line=null; // соперника уже нет, со следующим попробуем снова
 if(quiet){if(!hosted)backToLobby('Прямая связь не восстановилась, бой сброшен.')}
 else if(!playing&&lastRoom)lobby(lastRoom)
}
async function lineMessage(d){
 const l=line;
 if(!l||l.state!=='try'||!d||typeof d!=='object')return;
 if(d.k==='no'){lineFail(l,false);return}
 if(d.k==='hi'){
  if(l.hi)return;
  l.hi=true;l.got=d;
  if(!d.can||!canDirect()){lineFail(l);return}
  const mine=!!hosted?.r.active();
  l.host=mine||!d.hosting&&slot===0;
  if(quiet&&!mine&&!d.hosting)backToLobby('Соперник перезагрузил страницу, бой сброшен. Начните заново.');
  const pc=l.pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}]});
  pc.onicecandidate=e=>{if(e.candidate)l.my.add(e.candidate.type);if(e.candidate&&l===line)relay({k:'ice',c:e.candidate.toJSON()})};
  pc.onconnectionstatechange=()=>{if(pc.connectionState!=='failed')return;if(l===line)lineFail(l);else directLost(pc)};
  if(l.host){
   l.ch=pc.createDataChannel('vibelock');
   l.ch.onmessage=e=>{const m=JSON.parse(e.data);if(m.op==='sync')goDirect(l,m)};
   await pc.setLocalDescription();
   relay({k:'sdp',s:pc.localDescription.toJSON()})
  }else pc.ondatachannel=e=>{
   const ch=l.ch=e.channel;
   ch.onmessage=e=>goDirect(l,JSON.parse(e.data));
   const hello=()=>{if(l===line&&!l.synced){l.synced=true;ch.send(JSON.stringify({op:'sync',type:chosen}))}};
   ch.onopen=hello;if(ch.readyState==='open')hello()
  };
  return
 }
 if(!l.pc)return;
 if(d.k==='ice'){
  const kind=/ typ (\w+)/.exec(d.c?.candidate||'')?.[1];if(kind)l.his.add(kind);
  if(l.pc.remoteDescription)await l.pc.addIceCandidate(d.c).catch(()=>{});else l.queue.push(d.c);return}
 if(d.k!=='sdp')return;
 await l.pc.setRemoteDescription(d.s);
 for(const c of l.queue.splice(0))await l.pc.addIceCandidate(c).catch(()=>{});
 if(!l.host){await l.pc.setLocalDescription();relay({k:'sdp',s:l.pc.localDescription.toJSON()})}
}
// Канал открыт у обоих: сервер больше не нужен, комната на нём освобождается
function goDirect(l,first){
 if(l!==line||l.state!=='try')return;
 const {pc,ch}=l,ticket=netTicket;
 line=null;clearTimeout(l.timer);clearTimeout(rejoinTimer);clearTimeout(reconnectTimer);
 why='';relay({k:'ok',ms:Math.round(performance.now()-l.since)});
 signal?.post({op:'leave'});closeSignal();
 transport=pc;direct=true;quiet=false;
 let heard=performance.now();
 const push=m=>{if(ch.readyState==='open'&&(ch.bufferedAmount<240000||m.op!=='state'||m.g.win!==-1))ch.send(wireJSON(m))};
 ch.onclose=()=>directLost(pc);
 clearInterval(lineWatch);
 lineWatch=setInterval(()=>{
  const now=performance.now();
  if(!playing||document.hidden)heard=now;else if(now-heard>6000)directLost(pc)
 },1000);
 if(l.host){
  me=0;
  const resumed=!!hosted;
  if(!hosted){
   const r=room(chosen,(t,m)=>{if(t)hosted?.push(m);else fromNetwork(structuredClone(m))},HEROES[first.type]?first.type:0);
   hosted={r,push,timer:0,clock:startClock(r.step)};
   wireSend=m=>r.receive(0,m)
  }
  const {r}=hosted;
  hosted.push=push;clearTimeout(hosted.timer);
  ch.onmessage=e=>{
   if(ticket!==netTicket||e.data.length>2048)return;
   heard=performance.now();r.receive(1,JSON.parse(e.data))
  };
  push({op:'id',t:1});
  if(resumed)r.status(1,true);else r.hello()
 }else{
  me=1;wireSend=push;
  ch.onmessage=e=>{if(ticket===netTicket){heard=performance.now();fromNetwork(JSON.parse(e.data))}};
  fromNetwork(first)
 }
 pingLoop()
}
function startClock(step){
 const w=new Worker(new URL('clock.js',import.meta.url));
 let prev=performance.now(),pool=0;
 w.onmessage=()=>{
  const now=performance.now();pool+=min(.3,(now-prev)/1000);prev=now;
  while(pool>=TICK){step();pool-=TICK}
 };
 return w
}
function stopHosted(){if(hosted){clearTimeout(hosted.timer);hosted.clock.terminate();hosted=null}}
// Прямая связь пропала. Идущий бой ведущий держит 30 секунд, оба ищут друг друга через сервер.
function directLost(pc){
 if(pc!==transport)return;
 transport=null;direct=false;clearInterval(lineWatch);pc.close();
 if(finalScreen){linkLost();return}
 if(hosted?.r.active()){
  const {r}=hosted;
  quiet=true;hosted.push=()=>{};r.status(1,false);
  hosted.timer=setTimeout(()=>{r.award(0,'timeout');linkLost()},HOLD)
 }else if(playing&&!hosted){
  quiet=true;wireSend=null;held(true,'Связь потеряна. Возвращаемся в матч…');
  rejoinTimer=setTimeout(()=>backToLobby('Соперник не вернулся, бой сброшен.'),HOLD+1000)
 }else disconnect();
 connectRoom(roomCode())
}
function backToLobby(text){
 clearTimeout(rejoinTimer);quiet=false;
 if(!signal||!lastRoom){failed(text);return}
 held(false);resetView();me=slot;wireSend=signal.post;pingLoop();
 lobby(lastRoom);note(text)
}
function network(){
 disconnect();
 let code=roomCode();
 if(!code){code=hex(5);setRoom(code)}
 connectRoom(code)
}
function note(msg){if($('netstate'))$('netstate').textContent=msg}
const $=id=>document.getElementById(id),view=$('view'),ui=$('hud'),ctx=ui.getContext('2d');
const btn=(id,label,style='secondary')=>'<button id="'+id+'" class="'+style+'">'+label+'</button>';
let chosen=0,me=0,game=null,online=false,playing=false,paused=false,locked=false,fallback=false;
let draw=null,screenW=0,screenH=0,ratio=1,sensitivity=1,quality=1,yaw=0,pitch=0,zoom=0,count=0;
let message='',messageTime=0,pain=0,hitTime=0,effects=[],feedback=[],shake=0;
let pressed=new Set(),one={},firing=false,aiming=false,frame=0,lastInput=0,lastKey='',lastLook='',prevTime=0,pool=0,muted=false,audioCtx=null;
function resize(){
 screenW=innerWidth;screenH=innerHeight;document.documentElement.style.setProperty('--vh',screenH+'px');ratio=min(devicePixelRatio||1,2);
 ui.width=Math.round(screenW*ratio);ui.height=Math.round(screenH*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
 let sz=min(1.5,ratio,2160/screenH)*quality;view.width=Math.round(screenW*sz);view.height=Math.round(screenH*sz)
}
window.addEventListener('resize',resize);
function ensureGame(){
 if(draw)return true;
 try{resize();draw=renderer(view);return true}
 catch(e){$('err').textContent=e.message;return false}
}
const LINES={"start": "Дуэль начинается. Защитите стража!", "first": "Первая кровь!", "kill": "Противник повержен.", "down": "Вы повержены.", "tower": "Ваш страж под атакой!", "low": "Страж на грани разрушения!", "push": "Вражеский страж ослаблен.", "wave": "Идёт подкрепление!", "respawn": "Снова в бою.", "win": "Победа! Порт за нами.", "loss": "Поражение. Порт потерян.", "streak": "Три убийства подряд!", "ult": "Высшая способность открыта.", "parry": "Отличный блок!"};
let voiceMode='auto',voiceVolume=.82,radioId=0,announcer=null,speechBusy=0,speechPriority=0,callFlags={},voiceTimer=0,talk=null;
const voiceSet=()=>{try{return window.speechSynthesis?.getVoices().filter(z=>/^ru\b/i.test(z.lang))||[]}catch{return []}};
voiceSet();
function hush(){
 radioId++;clearTimeout(voiceTimer);
 if(talk){try{window.speechSynthesis.cancel()}catch{}talk=null}
 if(announcer){announcer.pause();announcer=null}
 speechBusy=speechPriority=0
}
function callRadio(id,level=1){
 if(muted||voiceMode==='off'||voiceVolume<=0||!LINES[id])return;
 const now=performance.now();
 if(now<speechBusy&&level<=speechPriority)return;
 hush();
 const token=radioId;
 speechBusy=now+2550;speechPriority=level;
 const backup=()=>{
  if(token!==radioId||muted||typeof Audio==='undefined')return;
  try{
   announcer=new Audio('data:audio/mpeg;base64,'+AUDIO6[id]);
   announcer.volume=voiceVolume;
   announcer.play().catch(()=>{})
  }catch{}
 };
 if(voiceMode!=='radio'&&window.speechSynthesis&&typeof SpeechSynthesisUtterance!=='undefined'){
  const voices=voiceSet(),voice=voices.find(z=>z.localService)||voices[0];
  if(voice)try{
   const u=new SpeechSynthesisUtterance(LINES[id]);talk=u;
   u.lang='ru-RU';u.voice=voice;u.rate=1.04;u.pitch=.79;u.volume=voiceVolume;
   let failed=false;
   const fail=()=>{
    if(token!==radioId||failed)return;failed=true;clearTimeout(voiceTimer);
    try{window.speechSynthesis.cancel()}catch{}talk=null;backup()
   };
   u.onstart=()=>{if(token===radioId)clearTimeout(voiceTimer)};
   u.onend=()=>{if(token===radioId){clearTimeout(voiceTimer);talk=null}};
   u.onerror=fail;voiceTimer=setTimeout(fail,1400);
   window.speechSynthesis.speak(u);return
  }catch{clearTimeout(voiceTimer)}
 }
 backup()
}
function commentary6(events){
 if(!game||game.win!==-1)return;
 for(let [kind,a,b,c] of events){
  if(kind==='wave'&&a===1)callRadio('start',3);
  if(kind==='wave'&&a>1&&a%3===1)callRadio('wave');
  if(kind==='ko'){
   const first=game.h[0].kills+game.h[1].kills===1;
   callRadio(first?'first':a===me?'down':game.book[me].streak===3?'streak':'kill',4)
  }
  if(kind==='spawn'&&a===me)callRadio('respawn',2);
  if(kind==='learn'&&a===me&&b===3&&c===0)callRadio('ult',2);
  if(kind==='counter'&&b===me&&!(callFlags.block>game.tick)){
   callRadio('parry',1);callFlags.block=game.tick+1800
  }
  if(kind==='hit'&&a===2+me&&!(callFlags.hold>game.tick)){
   callRadio('tower',2);callFlags.hold=game.tick+2400
  }
 }
 for(let t=0;t<2;t++)if(!callFlags['low'+t]&&game.b[t].hp<=game.b[t].max*.25){
  callFlags['low'+t]=true;callRadio(me===t?'low':'push',3)
 }
}
function finaleSound(win){
 hush();
 const notes=win?[196,293.66,392,493.88,587.33,783.99]:[293.66,246.94,220,196,146.83];
 notes.forEach((hz,j)=>{
  tone(hz,hz*.999,.68,.046,'triangle',j*.111);
  tone(hz/2,hz/2,.83,.052,'sine',j*.111)
 });
 hiss(2000,110,.9,.13);
 callRadio(win?'win':'loss',6)
}
const PREFS=NS+'ds:vibelock';
function keepPrefs(){
 try{localStorage.setItem(PREFS,JSON.stringify({voiceMode,voiceVolume,sensitivity,muted,leftGuard,viaServer}))}catch{}
}
function loadPrefs(){
 try{
  const c=JSON.parse(localStorage.getItem(PREFS));if(!c)return;
  if(['off','auto','radio'].includes(c.voiceMode))voiceMode=c.voiceMode;
  if(Number.isFinite(c.voiceVolume))voiceVolume=clamp(c.voiceVolume,0,1);
  if(Number.isFinite(c.sensitivity))sensitivity=clamp(c.sensitivity,.2,2.6);
  muted=!!c.muted;leftGuard=!!c.leftGuard;viaServer=!!c.viaServer;
  $('audio').classList.toggle('silent',muted);$('audio').title=muted?'Включить звук':'Выключить звук'
 }catch{}
}

let outputBus=null;
function outputMix(){
 if(outputBus)return outputBus;
 if(!audioCtx.createDynamicsCompressor)return audioCtx.destination;
 const comp=audioCtx.createDynamicsCompressor();
 comp.threshold.value=-13;comp.knee.value=9;comp.ratio.value=5;
 comp.attack.value=.003;comp.release.value=.165;
 comp.connect(audioCtx.destination);outputBus=comp;
 return outputBus
}
function audioOn(){
 if(muted)return;
 try{if(!audioCtx)audioCtx=new AudioContext();if(audioCtx.state==='suspended')audioCtx.resume()}catch{}
}
function tone(hz,end,life,volume=.04,wave='sine',delay=0){
 if(!audioCtx||muted)return;
 const t=audioCtx.currentTime+delay,src=audioCtx.createOscillator(),gain=audioCtx.createGain();
 src.type=wave;src.frequency.setValueAtTime(hz,t);src.frequency.exponentialRampToValueAtTime(end,t+life);
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.007);gain.gain.exponentialRampToValueAtTime(.0001,t+life);
 src.connect(gain);gain.connect(panBus||outputMix());src.start(t);src.stop(t+life+.015);
}
function chime(){tone(450,650,.11,.041,'triangle');tone(750,920,.17,.029,'triangle',.064)}
function banner(s,t=2){message=s;messageTime=t}
let noiseBuffer=null;
function hiss(from,to,len,vol,delay=0,Q=.73){
 if(!audioCtx||muted||vol<=0)return;
 const ctx=audioCtx,t=ctx.currentTime+delay;
 if(!noiseBuffer){
  noiseBuffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const a=noiseBuffer.getChannelData(0);
  for(let n=0;n<a.length;n++)a[n]=Math.random()*2-1;
 }
 const source=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),amp=ctx.createGain();
 source.buffer=noiseBuffer;bp.type='bandpass';bp.Q.value=Q;
 bp.frequency.setValueAtTime(from,t);bp.frequency.exponentialRampToValueAtTime(to,t+len);
 amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(vol,t+min(len*.16,.024));
 amp.gain.exponentialRampToValueAtTime(.0001,t+len);
 source.connect(bp);bp.connect(amp);amp.connect(panBus||outputMix());
 source.start(t,Math.random()*.27);source.stop(t+len+.01)
}
const durationFx={guard:.24,counter:.49,impact:.332,windup:.095,spring:.23,swing:.192,lock:.3,salvo:.247,smash:.43,magazine:.15,jump:.14};
function fightAudio(e){
 const [kind,p,team,heavy,who]=e;
 const player=game.h[me],d=hypot(player.x-p[0],player.z-p[2]);
 let vol=1/(1+.075*d+.0034*d*d),seed=.91+Math.random()*.18;
 if(d>45)return;
 const sound=(a,b,len,v,w='sine',delay=0)=>tone(a*seed,b*seed,len,v*vol,w,delay);
 const sh=(a,b,len,v,delay=0,q=.73)=>hiss(a*seed,b*seed,len,vol*v,delay,q);
 if(kind==='windup'){
  sh(250,1230,.15,.115);sound(174,436,.108,.029,'triangle')
 }else if(kind==='spring'){
  sh(1740,182,.34,.31);sound(234,51,.225,.083,'triangle');sound(411,57,.29,.035,'sawtooth',.021)
 }else if(kind==='swing'){
  sh(who?2530:1760,314,who?.247:.148,who?.31:.183);
  sound(who?144:219,65,.112,.053,'triangle')
 }else if(kind==='impact'){
  sound(heavy?123:177,heavy?29:51,heavy?.33:.197,heavy?.237:.154);
  sound(581,78,.092,.073,'triangle');sh(3150,417,.124,.34);sh(422,83,heavy?.34:.22,.43,.014);
  if(!game.h[team].type){sound(747,443,.149,.037,'triangle');sound(1473,927,.168,.026,'sine',.029)}
  if(heavy){sh(1317,157,.15,.138,.059);sound(104,38,.22,.077,'sine',.053)}
  if(who===me||team===me)shake=max(shake,heavy?.024:.01)
 }else if(kind==='guard'){
  sh(610,4130,.163,.171);sound(326,711,.176,.059,'triangle');sound(731,996,.18,.022,'sine',.053)
 }else if(kind==='counter'){
  shake=max(shake,.019);
  sh(6733,920,.247,.44);sound(129,39,.32,.196);
  for(let [i,h] of [876,1314,2280,3184].entries())sound(h,h*.994,.74-i*.12,.079/(1+i*.7),'sine',i*.005);
  if(heavy===me){sound(527,178,1.33,.038,'sine',.141);sound(516,170,1.47,.025,'sine',.155)}
  else banner('ПАРИРОВАНО   •   ВРАГ ОГЛУШЁН',1.22)
 }else if(kind==='lock'){
  sound(128,687,.476,.106,'triangle');sh(147,1754,.43,.21);
  if(heavy===me){tone(627,803,.09,.031);tone(641,816,.12,.026,'sine',.144)}
 }else if(kind==='salvo'){
  sh(4640,182,.49,.59);sound(215,42,.49,.24);sound(623,157,.386,.088,'triangle')
 }else if(kind==='smash'){
  sh(1873,79,.36,.359);sound(162,27,.367,.186);sound(417,85,.18,.049,'triangle');shake=max(shake,.016*vol)
 }else if(kind==='magazine'){
  sh(3714,982,.092,.18);sound(734,370,.059,.034,'triangle',.063);sh(4900,680,.126,.26,.085)
 }else if(kind==='jump')sh(764,215,.248,.135)
}

const transient={foot:.2,land:.38,slide:.35,roll:.37,gust:.29,double:.37,edge:.34,dive:.24,vaultJump:.39,rebound:.39,pop:.151,chip:.285,scrap:1.26,sparkHit:.227,critical:.22,empty:.38};
let weight=0,heave=0,sway=0,drift=0,critTime=0,lowStam=0,damageTrail=0;
function impulse(amount,side=0){
 heave=clamp(heave+amount,-2.67,2.67);drift=clamp(drift+side,-1.65,1.65)
}
function eventVolume(p){
 let a=game.h[me],d=hypot(a.x-p[0],a.z-p[2]);
 return 1/(1+.17*d+.005*d*d)
}
function audioNodeAt(p){
 let base=outputMix();
 if(!audioCtx.createStereoPanner)return base;
 let a=game.h[me],dx=p[0]-a.x,dz=p[2]-a.z;
 let pan=audioCtx.createStereoPanner();
 pan.pan.value=clamp((dx*cos(yaw)-dz*sin(yaw))/(3+hypot(dx,dz)),-.92,.92);
 pan.connect(base);return pan
}
let panBus=null;
function foley(e){
 const [kind,p,t,dir,amount,id]=e;
 const power=eventVolume(p),variation=.88+.24*Math.random();
 if(t===me&&kind==='empty'){lowStam=.49;tone(189,84,.17,.043,'triangle');return}
 if(kind==='critical'){if(t===me){critTime=.18;tone(1610,1050,.145,.038);tone(2090,1410,.124,.019,'triangle',.038)}return}
 if(t===me){
  if(kind==='land')impulse(-1.85*amount);
  if(kind==='roll')impulse(-.79,.94*cos(dir-yaw));
  if(kind==='slide')impulse(-1,.38);
  if(['gust','vaultJump','double','rebound'].includes(kind))impulse(.91,.42*sin(dir-yaw))
 }
 if(kind==='sparkHit'&&id===me)impulse(-min(1.33,amount*1.18),sin(dir-yaw)*amount);
 if(!audioCtx||muted||power<.026)return;
 panBus=audioNodeAt(p);
 const thump=(a,b,l,v,k=0)=>tone(a*variation,b,l,v*power,'sine',k);
 const air=(a,b,l,v,k=0)=>hiss(a*variation,b,l,v*power,k);
 if(kind==='foot'||kind==='land'){
  let l=kind==='land',heavy=!game.h[t].type,V=(l?1:.42)*(heavy?1.18:.85)*amount;
  thump(heavy?126:173,42,.135,.119*V);air(1260,119,.126,.22*V);
  if(heavy)air(4326,881,.089,.147*V,.043);
  if(l)thump(93,26,.29,.145*V,.036)
 }else if(kind==='slide'){
  air(3673,448,.64,.322);air(911,83,.51,.265,.091);thump(131,42,.238,.126)
 }else if(['double','roll','vaultJump','rebound','gust','dive','edge'].includes(kind)){
  air(511,3150,.185,.215);air(2286,127,.326,.286,.058);
  thump(kind==='roll'?141:222,37,.242,.118);
  if(kind==='roll'||kind==='edge'){thump(117,51,.156,.118,.24);air(942,124,.18,.257,.244)}
 }else if(kind==='pop'){
  thump(amount?201:358,56,.173,.153);air(1724,261,.125,.211);thump(905,218,.08,.037,.021)
 }else if(kind==='sparkHit'||kind==='chip'){
  const metal=kind==='chip'||id>1;
  air(metal?5445:2160,334,.097,.205);thump(metal?342:162,46,.13,.102);
  if(metal)thump(1475,804,.152,.036,.016)
 }else if(kind==='scrap'){
  for(let j=0;j<4;j++){
   air(3782,387,.147,.283,j*.087);thump(852+j*113,153+j*54,.116,.065,j*.083)
  }
  thump(113,28,.32,.151);air(2601,571,.14,.181,.558)
 }
 panBus=null
}
function physicalCamera(camera,a,dt,time){
 const n=max(1,Math.ceil(dt*120)),h=dt/n;
 for(let j=0;j<n;j++){
  heave-=((500*weight)+(27*heave))*h;weight+=heave*h;
  drift-=((305*sway)+(23*drift))*h;sway+=drift*h
 }
 let stride=a.ground&&!a.roll&&!a.slide&&!a.dead?min(1,a.walk/8):0;
 let rise=weight+.018*stride*sin(2*a.step)-.094*(a.land||0);
 let x=sway+.023*stride*cos(a.step);
 const tilt=clamp(sway*.23,-.025,.025);
 camera.o=add(camera.o,add(mul(camera.r,x),mul(camera.u,rise)));
 camera.r=unit(add(camera.r,mul(camera.u,tilt)));camera.u=cross(camera.f,camera.r);
 camera.tan+=abs(weight)*.11+.0026*shake*sin(time*95);
 critTime=max(0,critTime-dt);lowStam=max(0,lowStam-dt);
 damageTrail=max(a.hp,damageTrail-dt*max(45,(damageTrail-a.hp)*2.19));
}

function processFx(events){
 commentary6(events);
 for(let e of events){
  let [kind,a,b,c,d,who]=e;
  if(kind==='rite'){
   const gain=eventVolume(a)*.076;
   effects.push({e,life:.46,age:0});
   if(c>=4){tone(292,246,.71,gain);tone(583,574,.62,gain*.45,'sine',.055);hiss(1053,136,.374,gain*1.94)}
   else{tone(459,862,.2,gain,'triangle');hiss(3360,177,.29,gain*1.89)}
   continue
  }
  if(transient[kind]){
   effects.push({e,life:transient[kind],age:0});foley(e);continue
  }
  if(kind==='ray'&&(d==='gun'||d==='silk'))effects.push({e:['case',a,c,game.h[c].yaw],age:0,life:1.07});
  if(kind==='ray'&&who===me)impulse(d==='gun'?.36:.227,(Math.random()-.5)*.19);
  if(kind==='ray'&&who===me&&d==='gun'){hiss(3162,661,.088,.043,.19);tone(1341,668,.092,.008,'sine',.22)}
  if(kind==='burst'||kind==='boom'||kind==='smash'){
   const v=eventVolume(a);impulse(-v*(kind==='burst'?3.19:1.56),v*(Math.random()-.5)*1.63);
   tone(100,31,.49,.186*v);hiss(1062,83,.513,.39*v,.069)
  }
  if(['clank','hook','plant','punch','beam','oil','dash','charge'].includes(kind)){
   const vol=eventVolume(a),metal=kind==='hook'||kind==='clank'||kind==='plant';
   if(metal){
    for(let j=0;j<4;j++)hiss(4270,688,.087,.134*vol,.038*j);
    tone(682,212,.19,.098*vol,'triangle')
   }else{hiss(1760,114,.346,.34*vol);tone(145,32,.317,.123*vol)}
   if(b===me)impulse(kind==='beam'?1.83:.919,kind==='hook'?-.68:.386)
  }
  if(kind==='guardReady'&&a===me){tone(726,857,.134,.023,'triangle');tone(1212,1311,.141,.014,'sine',.055)}
  else if(durationFx[kind]){
   effects.push({e,life:durationFx[kind],age:0});
   fightAudio(e)
  }else if(kind==='soul'){
   effects.push({e,life:.42,age:0});
   if(a===me){
    earned.push({num:b,why:d,age:0});
    tone(d==='deny'?1080:690,1320,.165,.029,'triangle');
    if(who){banner(game.h[me].souls>=3800&&game.h[me].level===7?'УЛЬТА ОТКРЫТА':'УРОВЕНЬ '+game.h[me].level+'    /    TAB  •  НАВЫКИ');chime()}
   }
  }else if(kind==='learn'&&a===me){banner(HEROES[game.h[me].type].skills[b].toUpperCase()+(c?'   /   '+c:'   •   ОТКРЫТО'),1.58);chime()}
  else if(kind==='locked'&&a===me)banner('НАВЫК ЗАКРЫТ   /   TAB',1.2);
  else if(kind==='miss'&&a===me)banner(b?'НУЖНА ЦЕЛЬ БЛИЖЕ 6 М':'ПОДОЙДИ БЛИЖЕ',.85);
  else if(['oil','ignite','clank','burst','punch'].includes(kind)){
   effects.push({e,life:kind==='burst'?.61:kind==='oil'?.43:.31,age:0});
   if(kind==='burst'){let vol=eventVolume(a);tone(164,27,.56,.14*vol);tone(81,22,.39,.033*vol,'sawtooth');shake=.015*vol}
   else tone(kind==='clank'?770:320,64,.18,.042,'triangle')
  }else if(kind==='plant'){tone(1160,750,.13,.06,'triangle');tone(750,1360,.14,.05,'triangle',.13)}
  else if(kind==='charge')tone(117,698,.8,.059,'triangle');
  else if(kind==='hook')tone(239,992,.31,.043,'sawtooth');
  else if(kind==='beam'){tone(234,51,1.7,.063,'triangle');tone(680,91,1.28,.018,'sawtooth')}
  else if(kind==='ray'){
   let life=({hook:.34,orb:.22,laser:.51,tower:.19,pellet:.106,gun:.082,fire:.082,meteor:.47})[d]||.12;
   effects.push({e,life,age:0});
   let vol=who===me?.055:.014/(1+dist(game.h[me],{x:a[0],z:a[2]})*.055);
   if(who===me)shake=max(shake,d==='laser'?.022:.003);
   if(d==='ghast'){tone(144,73,.18,vol,'triangle');tone(381,299,.15,vol*.51)}
   else if(d==='silk'){hiss(4212,824,.065,vol*1.7);tone(232,62,.104,vol*1.2,'triangle')}
   else if(d==='hook')tone(155,1020,.31,vol,'sawtooth');
   else if(d==='laser'||d==='meteor')tone(670,43,.77,vol*1.6,'sawtooth');
   else if(d==='tower')tone(300,47,.23,.074,'triangle');
   else if(d==='pellet')tone(520+Math.random()*183,210,.08,vol,'triangle');
   else{
    let variation=.92+Math.random()*.16;
    tone((d==='gun'?237:369)*variation,51,.14,vol,'triangle');tone(91*variation,34,.116,vol*1.24);
    if(d==='gun'){hiss(3210*variation,430,.089,vol*1.57);tone(1023*variation,598,.067,vol*.295,'triangle',.027)}
    else hiss(1160*variation,143,.143,vol*2.41)
   }
  }else if(kind==='hit'){
   if(b===me&&who){feedback.push({n:c,pos:d,offset:Math.random()*42-21,age:0});hitTime=.118;tone(920,522,.062,.025)}
   if(a===me){pain=min(1,pain+c/112+.09);tone(98,43,.145,.081)}
  }else if(kind==='wave'){
   if(a===1||a===7)banner(a===1?'УНИЧТОЖЬ ВРАЖЕСКУЮ БАШНЮ':'ВОЛНА 7  •  КРИПЫ БЬЮТ БАШНИ СИЛЬНЕЕ',2.15);chime()
  }else if(kind==='ko'){
   banner(a!==me?'СОПЕРНИК ПОВЕРЖЕН':'ТЫ ПОВЕРЖЕН',2.85);
   if(a!==me)chime()
  }else if(kind==='spawn'&&a===me){recenter();banner('ЗАЩИТА ПОСЛЕ ВОЗРОЖДЕНИЯ',1.5)}
  else if(kind==='boom'||kind==='dash'){
   effects.push({e,life:kind==='boom'?.47:.28,age:0});
   if(kind==='dash')hiss(2188,206,.315,.142);
   if(kind==='boom'){let vol=eventVolume(a);hiss(943,85,.451,.16*vol);tone(136,26,.42,.09*vol);tone(86,24,.25,.033*vol,'sawtooth')}else tone(245,62,.175,.057,'triangle')
  }else if(kind==='mark')tone(345,785,.8,.036,'triangle')
 }
}
function panel(title,content){
 $('dialog').innerHTML='<h2>'+title+'</h2>'+content;$('overlay').hidden=false
}
function hidePanel(){leaveBoard();$('overlay').hidden=true;$('dialog').innerHTML='';$('dialog').scrollTop=0}
let leftGuard=false;
const guardLetter=()=>leftGuard?'Ф':'F';
function settings(){
 return '<label class="set">Парирование<select id="guardKey" style="color:#ffdc95;background:#16212a;padding:5px;border:1px solid #6b6251"><option value="F">F · движение влево на A</option><option value="A" '+(leftGuard?'selected':'')+'>Ф (A) · влево на F</option></select></label><label class="set">Чувствительность обзора<input id="sense" type="range" min="0.2" max="2.6" step="0.1" value="'+sensitivity+'"></label><label class="set">Диктор<select id="voices6"><option value="auto">Русский · авто</option><option value="radio">Радио · EN</option><option value="off">Выключен</option></select></label><label class="set">Громкость диктора<input id="vol6" type="range" min="0" max="1" step=".05" value="'+voiceVolume+'"></label><small>Без русского голоса в браузере включится английская радиозапись.</small>'+btn('checkVoice','Проверить голос')
}
function bindSettings(){
 $('guardKey').onchange=e=>{leftGuard=e.target.value==='A';resetKeys();keepPrefs()};
 $('sense').oninput=e=>{sensitivity=+e.target.value;keepPrefs()};
 $('voices6').value=voiceMode;$('voices6').onchange=e=>{hush();voiceMode=e.target.value;keepPrefs()};
 $('vol6').oninput=e=>{voiceVolume=+e.target.value;if(announcer)announcer.volume=voiceVolume;keepPrefs()};
 $('checkVoice').onclick=()=>{hush();audioOn();callRadio('start',5)}
}
let study=false,practice=false,idleBot=false,boardVersion='',earned=[],skillMsg='';
function skillBoard(){
 if(!playing)return;
 if(study){resume();return}
 study=true;paused=true;resetKeys();skillMsg='';
 if(document.pointerLockElement)document.exitPointerLock();
 $('dialog').classList.add('study');drawBoard();
}
function buySkill(n){
 if(!playing)return;
 let a=game.h[me],rank=a.ranks[n];
 if(!readyToBuy(a,n)){
  const s=rank===3?'Уже на максимуме':rank<0?n===3?'Ульта откроется на 3 800 душах':'Следующий выбор на '+(a.souls<1100?'1 100':'2 000')+' душах':'Нужно очков — '+COST[rank];
  if(study){skillMsg=s;drawBoard()}else banner(s);return
 }
 if(online){wireSend({op:'buy',n});return}
 upgrade(game,a,n);
 skillMsg=SKILLS[a.type][n][0]+(rank===-1?'  •  открыто':'  •  ступень '+(rank+1));
 tone(457,920,.16,.045,'triangle');
 if(study)drawBoard()
}
function drawBoard(){
 const a=game.h[me];
 boardVersion=[a.souls,a.ap,a.ranks.join('')].join('/');
 const cards=SKILLS[a.type].map(([name,desc,...levels],n)=>{
  let r=a.ranks[n],can=readyToBuy(a,n),caption=r===3?'Максимум':r===-1?n===3?'3 800 душ':can?'Открыть':(a.souls<1100?'1 100':'2 000')+' душ':'Улучшить  /  '+COST[r]+' ОУ';
  return '<article class="card'+(can?' can':'')+'"><h3><span>'+(n+1)+'</span>'+name+'</h3><div class="info">'+desc+'</div><div class="tiers">'+levels.map((x,j)=>'<div class="'+(r>j?'done':r===j?'next':'')+'"><i>'+(r>j?'✓':COST[j])+'</i><span>'+x+'</span></div>').join('')+'</div><button id="buy'+n+'" class="'+(can?'main':'secondary')+'" '+(can?'':'disabled')+'>'+caption+'</button></article>'
 }).join('');
 const hint=a.keys?'Выбери обычный навык  •  доступно '+a.keys:''+(touch.on?'Нажми на карточку, чтобы улучшить':'Зажми Z и нажми 1–4 для быстрой прокачки');
 panel(HEROES[a.type].name+'   /   Навыки','<div class="income"><b>Добыто '+a.souls+' душ</b><span>Уровень '+a.level+'</span><b>'+a.ap+' ОУ</b><small>'+(MILESTONES[a.level]?'Следующий уровень через '+(MILESTONES[a.level]-a.souls)+' душ':'Все уровни получены')+'</small></div><div style="font-size:.89em;color:#e4c990">Здоровье '+a.max+'　•　Пули +'+(100*bulletGain(a)).toFixed(1)+'%　•　Магия +'+(100*spellGain(a)).toFixed(1)+'%　•　Возрождение '+reviveDelay(a).toFixed(2)+' с</div><div class="hand">'+cards+'</div><div class="row"><small>'+(skillMsg||hint)+'<br>'+(online?'Матч продолжается':'Бой на паузе')+'   ·   ОУ — очки улучшений</small>'+btn('resumeBoard','Tab   /   В бой','main')+'</div>');
 for(let n=0;n<4;n++)$('buy'+n).onclick=()=>buySkill(n);
 $('resumeBoard').onclick=resume
}
function leaveBoard(){
 study=false;shopping=false;$('dialog').classList.remove('study','market','foyer','results6')
}
function help(){
 panel('Управление',(touch.on?'<p><b>Телефон.</b> Палец слева ведёт героя, справа поворачивает камеру. С кнопки огня и с навыков можно сразу вести прицел. Удар: нажми для быстрого, удержи для тяжёлого. Вверху справа меню, прокачка, лавка и счёт (удерживай).</p>':'')+'<div class="keys"'+(touch.on?' hidden':'')+'>'+[['← → / 1–4','Выбор героя в меню'],[leftGuard?'WFSD':'WASD','Движение'],['Пробел','Прыжок'],['ЛКМ','Огонь'],['ПКМ','Прицел'],['Shift','Перекат / рывок в воздухе'],['C','Присесть / скользить'],['Shift + C','Подкат после переката'],['R','Перезарядка'],['1–4','Навыки'],['Tab','Прокачка'],['B','Лавка'],['H','Счёт и сборки'],['Q','Быстрый удар'],['Удерживай Q','Удар с подскоком'],[guardLetter(),'Парирование'],['Z + 1–4','Улучшить']].map(([k,s])=>'<div><kbd>'+k+'</kbd> '+s+'</div>').join('')+'</div>'+
 '<p><b>Лавка.</b> Нажми B. Покупки и продажа доступны в светящемся круге сбоку от своего стража. На мини-карте лавки отмечены золотом. Уровень считается по всем добытым душам. В тренировке N останавливает бота, T восстанавливает силы.</p><p><b>Движение.</b> Беги вперёд без стрельбы, чтобы разогнаться. На скорости или в конце переката зажми C. Во время подката патроны не расходуются. Когда деления под прицелом станут голубыми, нажми пробел для прыжка из переката.</p>'+
 '<p><b>Выносливость.</b> Одно деление за 4,5 с. Перекат, рывок в воздухе, второй прыжок и прыжок из переката расходуют по одному. В воздухе у стены нажми пробел. Первый отскок бесплатный, следующие стоят по половине деления. Shift с зажатой C в воздухе ускоряет падение за полделения. Чтобы подтянуться, прыгни и двигайся к краю препятствия.</p>'+
 '<p><b>Ближний бой.</b> Выпад срабатывает после 0,33 с удержания Q. Блок на 0,5 с отражает удар рукой и апперкот. Атакующий оглушён 2 с. После промаха блок восстанавливается 5 с. В тренировке нажми G, чтобы отработать парирование.</p>'+
 '<p><b>Стрельба.</b> Рядом с прицелом видны расстояние и доля урона пули до бонусов. У Буксира урон снижается после 11 м, у Искры после 14 м.</p>'+
 '<p><b>Волны.</b> Подкрепления выходят с обеих сторон каждые 20 секунд. Удерживай H, чтобы увидеть счёт и предметы участников.</p><p><b>Души.</b> Подойди к зелёной капле на земле. В воздухе стреляй по зелёной, чтобы забрать свою долю, и по оранжевой, чтобы отнять её у соперника. Добивание рукой на Q сразу закрепляет воздушную долю.</p>'+
 '<p><b>Навыки.</b> Нажми 1, 2 или 3 для первого открытия. Ещё два выбора на 1 100 и 2 000 душах. Ульта откроется на 3 800. Прокачка сохраняется после гибели.</p>'+
 '<small>Буксир · 3 притягивает, 2 крепит мину, 1 отбрасывает. СКМ ставит мину на себя. Искра · 1 покрывает смолой, 2 оставляет огонь, 3 работает пассивно. Вуаль · бросай иглу из дыма и накапливай метки. Звонарь · удерживай луч на цели, чтобы направлять черепа. Ульта у всех на 4. Подведи крипов под башню, чтобы снять броню. С 7-й волны передние крипы становятся крепче, а урон всех крипов по башням растёт.</small>'+
 settings()+btn('out','Назад','main'));
 bindSettings();$('out').onclick=()=>playing?pauseGame():hidePanel()
}
let shopping=false,shelf=0,picked=0,shopVersion='',notice='';
const priceTag=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const ico=id=>'<svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+goods[id].path+'"/></svg>';
const versionOf=a=>[a.souls,a.spent,a.bag?.join(','),inStore(a),Math.ceil(dist(a,stores[a.t]))].join('/');
function showStore(){
 if(shopping){resume();return}
 if(!playing||paused)return;
 shopping=true;paused=true;resetKeys();notice='';
 if(document.pointerLockElement)document.exitPointerLock();
 $('dialog').classList.add('market');paintMarket()
}
function paintMarket(){
 const a=game.h[me],bag=a.bag||[],money=wallet(a),near=inStore(a),item=goods[picked],sell=owns(a,picked);
 const enabled=near&&(sell||bag.length<8&&item.price<=money),refund=item.price*(a.sandbox?1:.5);
 const reason=!near?(a.hp<=0?'Дождись возрождения':'Подойди к своей лавке  ·  '+Math.ceil(dist(a,stores[me]))+' м'):sell?'Продать за '+priceTag(refund):bag.length>=8?'Освободи ячейку':money<item.price?'Не хватает '+priceTag(item.price-money):'Купить за '+priceTag(item.price);
 shopVersion=versionOf(a);
 const chip=id=>'<span class="stamp" style="--metal:'+tints[goods[id].cat]+'">'+ico(id)+'</span>';
 let html='<div class="storeHead"><div><span class="kicker">ДОК 07　/　СНАБЖЕНИЕ</span><h2>Портовая лавка</h2></div><div class="purse">'+priceTag(money)+' <small>душ</small></div>'+btn('toBattle',touch.on?'В бой':'B  /  В бой')+'</div>';
 html+='<div class="tabs">'+categories.map((s,i)=>'<button id="shelf'+i+'" aria-pressed="'+(shelf===i)+'" style="--metal:'+tints[i]+'">'+s+'</button>').join('')+'</div>';
 html+='<div class="merch"><div class="wares">'+goods.filter(it=>it.cat===shelf).map(({id,name,price})=>
 '<button id="ware'+id+'" style="--metal:'+tints[shelf]+'" aria-pressed="'+(picked===id)+'">'+chip(id)+'<span>'+name+'<small class="'+(owns(a,id)?'bought':money<price?'dear':'')+'">'+(owns(a,id)?'✓ В сумке':priceTag(price)+' душ')+'</small></span></button>').join('')+'</div>';
 html+='<div class="receipt" style="--metal:'+tints[item.cat]+'">'+chip(picked)+'<h3>'+item.name+'</h3><span class="tier">'+categories[item.cat]+'　•　'+priceTag(item.price)+'</span><p>'+item.desc+'</p><button id="take" class="main" '+(enabled?'':'disabled')+'>'+reason+'</button></div></div>';
 html+='<div class="rack"><span>Снаряжение　'+bag.length+' / 8</span>'+Array.from({length:8},(_,i)=>bag[i]==null?'<div class="empty"></div>':'<button id="slot'+i+'" title="'+goods[bag[i]].name+'">'+chip(bag[i])+'</button>').join('')+'</div>';
 html+='<div class="fineprint"><span>'+(notice||'Выбери купленный предмет, чтобы продать за '+(a.sandbox?'полную стоимость.':'полцены.'))+'</span><span>'+(online?'Бой продолжается':'Бой на паузе')+'</span></div>';
 $('dialog').innerHTML=html;$('overlay').hidden=false;
 const inspect=id=>{picked=id;shelf=goods[id].cat;notice='';paintMarket()};
 $('toBattle').onclick=resume;
 for(let j=0;j<3;j++)$('shelf'+j).onclick=()=>inspect(j*8);
 for(let it of goods)if(it.cat===shelf)$('ware'+it.id).onclick=()=>inspect(it.id);
 bag.forEach((v,j)=>$('slot'+j).onclick=()=>inspect(v));
 $('take').onclick=()=>{
  if(!enabled)return;
  if(online){wireSend({op:'trade',id:picked,sale:sell});$('take').disabled=true;notice='';return}
  if(trade(game,a,picked,sell)){
   notice=(sell?'Продано  ·  ':'Куплено  ·  ')+item.name;chime();paintMarket()
  }
 }
}
let opponent=-1;
const rival=()=>opponent<0?chosen^1:opponent;
const roles=['Захват и контроль','Огонь и мобильность','Засада и точность','Призыв и истощение'];
const hue6=['#69eddf','#ff9860','#ecacff','#8cfcbe'];
const weapons6=['Гарпунная пушка','Зажигательные патроны','Парные пистолеты','Поглощающий луч'];
const kits6=[
 ['Подбрось врагов. Удар о землю заденет соседние цели.','Прикрепи бомбу к цели. Взрыв через 3,5 секунды.','Притяни врага к себе. Во время захвата можно ставить мину.','Веди мощный луч по врагам. Он замедляет и обжигает.'],
 ['Облей врагов смолой. Они замедлятся и получат больше урона.','Промчись по улице, оставляя горящий след.','Попадания разогревают цель, затем она загорается.','Через 3,25 секунды оглуши врагов взрывом вокруг себя.'],
 ['Усыпи цель на 2,6 секунды. Последующий урон её разбудит.','Скройся в дыму и ускорься. С расстояния 6 м тебя видно.','Метки от попаданий усиливают следующие пули по той же цели.','Обстреливай сектор перед собой и уклоняйся от пуль.'],
 ['Выпусти четыре черепа. Луч укажет им приоритетную цель.','Останови врагов цепью рук и призови мертвеца.','Луч крадёт у цели урон оружия и сопротивление магии.','Подними надгробие. Каждые 4 секунды оно призывает мертвеца.']
];
const glyphs6=[
 ['M7 25 3 12 7 6 11 8 15 4 19 6 23 5 26 9 28 16 24 26 13 29ZM11 8 13 15M19 6 20 14M26 13 16 15 17 20 23 19','M5 18A11 11 0 1 0 27 18A11 11 0 1 0 5 18ZM14 7 17 3 24 6 27 2M9 17Q10 13 14 12M26 6 30 7','M16 11A4 4 0 1 0 16 3A4 4 0 1 0 16 11ZM16 11V28M10 15H22M4 17Q5 26 16 29Q27 26 28 17L23 21M4 17 9 21','M2 25 28 4 11 29ZM6 10 13 21M11 4 23 22M20 5H28V13'],
 ['M2 22 17 4 26 6 30 16 5 25ZM11 18 19 12M5 7 9 10M20 23 23 28','M3 5H20L14 14H29L13 28 16 19H4L9 12ZM23 5H29M3 24H8','M13 2C21 6 20 15 23 9C33 18 25 29 16 29C6 29 1 18 8 11L11 16Q15 12 13 2ZM11 27 16 18 21 27','M10 16A6 6 0 1 0 22 16A6 6 0 1 0 10 16ZM16 2V7M16 25V30M2 16H7M25 16H30M6 6 10 10M22 22 26 26M6 26 10 22M22 10 26 6'],
 ['M3 29 11 21 26 3 29 3 26 12 13 23M5 15 17 27M3 5H11L3 11H10','M1 7 16 11 31 7 27 19 22 23 16 19 10 23 5 19ZM7 14 12 16M20 16 25 14','M6 16A10 10 0 1 0 26 16A10 10 0 1 0 6 16ZM16 2V10M16 22V30M2 16H10M22 16H30M15 16H17','M9 28 11 21 2 7 6 3 15 17 13 29ZM23 28 21 21 30 7 26 3 17 17 19 29Z'],
 ['M4 17 3 10 9 4 22 4 29 10 27 19 23 21 22 28 10 28 9 21ZM9 13 13 15 9 17ZM23 13 19 15 23 17ZM14 24V28M18 24V28','M9 28 2 14 6 14 9 18 7 6 11 6 13 14 14 2 18 2 18 14 21 6 24 7 23 16 27 11 30 13 23 28Z','M2 7 11 16 2 25M30 7 21 16 30 25M16 2V8M16 24V30M16 11 20 16 16 21 12 16Z','M3 28H29M6 28V9L11 3H21L26 9V28M16 9V21M11 14H21']
];
function choose(n){
 chosen=n;
 $('menu').className='face'+n;
 for(let k=0;k<4;k++)$('pick'+k).setAttribute('aria-pressed',String(n===k));
 const h=HEROES[n];
 $('folio').textContent='0'+(n+1)+'   /   '+roles[n];
 $('headline').textContent=h.name;
 $('armament').textContent=weapons6[n];
 $('vital').textContent=h.hp+' ОЗ';
 $('against').textContent=HEROES[rival()].name;
 $('rivalMedal').className='miniFace face'+rival();
 $('powers').innerHTML=h.skills.map((s,i)=>'<button class="power" id="lore'+i+'" style="--shine:'+hue6[n]+'"><em><svg viewBox="0 0 32 32"><path d="'+glyphs6[n][i]+'"/></svg><b>'+(i+1)+'</b></em><span><strong>'+s+(n&&i===2?'<small>Пассивно</small>':i===3?'<small>Ульта</small>':'')+'</strong><span>'+kits6[n][i]+'</span></span><i>›</i></button>').join('');
 for(let i=0;i<4;i++)$('lore'+i).onclick=()=>{
  const [name,desc,...levels]=SKILLS[n][i];
  panel(name,'<p>'+desc+'</p><div class="tiers">'+levels.map((x,j)=>'<div class="next"><i>'+COST[j]+'</i><span>'+x+'</span></div>').join('')+'</div>'+btn('backPick','Назад к героям','main'));
  $('backPick').onclick=hidePanel
 }
}
function roster(){
 panel('Соперник','<div class="rivals">'+HEROES.map((h,k)=>'<button id="vs'+k+'" class="portrait face'+k+'" aria-pressed="'+(rival()===k)+'"><span>'+h.name+'</span></button>').join('')+'</div>'+btn('autoVs','Автоподбор для пары')+btn('backPick','Назад','back'));
 const pickOther=k=>{opponent=k;choose(chosen);hidePanel()};
 for(let k=0;k<4;k++)$('vs'+k).onclick=()=>pickOther(k);
 $('autoVs').onclick=()=>pickOther(-1);$('backPick').onclick=hidePanel
}
function resetKeys(){touch.reset();pressed.clear();one={};firing=false;aiming=false}
function resetView(){
 hush();finalScreen=false;
 playing=false;paused=false;online=false;resetKeys();cancelAnimationFrame(frame);
 if(document.pointerLockElement)document.exitPointerLock();
 document.body.classList.remove('battle');$('menu').hidden=false;$('toolbar').hidden=false;
 view.style.cursor='';hidePanel()
}
function home(){
 if(inRoom){wireSend?.({op:'leave'});inRoom=false;setRoom('')}
 disconnect();resetView()
}
function pauseGame(){
 if(!playing||study)return;
 paused=true;resetKeys();
 if(document.pointerLockElement)document.exitPointerLock();
 panel(online?'Матч продолжается':'Пауза',(online&&!direct&&why?'<small>Бой идёт через сервер. '+whyText()+'</small>':'')+btn('cont','Продолжить','main')+(touch.barsShown()?btn('bars','Убрать панели браузера'):'')+btn('pauseHelp','Управление')+settings()+(online?btn('giveup','Сдаться'):(practice&&touch.on?'<div class="pair">'+btn('tReset','Сброс')+btn('tBot',idleBot?'Пустить бота':'Стоп-бот')+btn('tSpar','Блок')+'</div>':'')+btn('return','Выйти в меню','back')));
 if(practice&&touch.on)for(const [id,code] of [['tReset','KeyT'],['tBot','KeyN'],['tSpar','KeyG']])$(id).onclick=()=>{resume();document.dispatchEvent(new KeyboardEvent('keydown',{code}))};
 if($('bars'))$('bars').onclick=()=>touch.gate(resume);
 bindSettings();$('cont').onclick=resume;$('pauseHelp').onclick=help;
 if(online)$('giveup').onclick=()=>{
  panel('Сдаться?', '<p>Победа достанется сопернику.</p>'+btn('cont','Продолжить','main')+btn('confirmLoss','Сдаться и завершить бой'));
  $('cont').onclick=resume;$('confirmLoss').onclick=()=>wireSend?.({op:'giveup'})
 };else $('return').onclick=home
}
function resume(){
 hidePanel();paused=false;prevTime=performance.now();audioOn();captureMouse()
}
function captureMouse(){
 if(!playing||paused||locked)return;
 if(touch.on){fallback=true;return}
 const drag=()=>{fallback=true;view.style.cursor='crosshair';banner('ЗАЖМИ ЛКМ ИЛИ ПКМ И ВЕДИ МЫШЬЮ',3)};
 try{let q=view.requestPointerLock();if(q&&q.catch)q.catch(drag)}catch{drag()}
}
document.addEventListener('pointerlockchange',()=>{
 let was=locked;locked=document.pointerLockElement===view;
 if(locked){fallback=false;view.style.cursor='none'}
 if(was&&!locked&&playing&&!paused)pauseGame()
});
document.addEventListener('pointerlockerror',()=>{fallback=true;view.style.cursor='crosshair'});
window.addEventListener('blur',()=>{resetKeys();if(playing&&!online&&!paused)pauseGame()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing&&!online&&!paused)pauseGame()});
function sparring(){
 if(game.win!==-1)return;
 idleBot=true;count=0;game.sparAt=game.tick+63;
 game.hands=[];game.needles=[];game.c=game.c.filter(b=>!b.summon);game.rounds=[];game.zones=[];game.bombs=[];game.fx=[];effects=[];messageTime=0;
 for(let a of game.h){
  const fresh=spawn(a.t,a.type);
  for(let k of Object.keys(a))if(!['bag','spent','sandbox','ranks','stock','cd','gate','ap','souls','level','kills','deaths','cs','max','bonus','bhits','bkills','keys'].includes(k))
   a[k]=fresh[k]??0;
  Object.assign(a,{x:0,z:a.t?3.2:-3.2,yaw:a.t?PI:.112,pitch:-.108,shield:0,hp:a.max});
 }
 recenter()
}
function sparInput(){
 let age=game.sparAt?game.tick+1-game.sparAt:100;
 return {...blank(1),yaw:game.h[1].yaw,melee:age===0,hold:age>=0&&age<=CHARGE}
}

function menuKey(e){
 if(playing||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return false;
 const digit=/^(Digit|Numpad)[1-4]$/.test(e.code)?Number(e.code.slice(-1))-1:-1;
 const step=e.code==='ArrowRight'?1:e.code==='ArrowLeft'?-1:0;
 if(digit<0&&!step)return false;
 const main=$('overlay').hidden;
 const group=main?'pick':$('dialog').querySelector?.('#peer0')?'peer':$('dialog').querySelector?.('#vs0')?'vs':'';
 if(!group)return false;
 let at=chosen;
 if(group==='vs'){
  const active=$('dialog').querySelector('.rivals .portrait:focus');
  at=active?Number(active.id.slice(-1)):rival();
 }
 const k=digit<0?(at+step+4)%4:digit;
 const card=$(group+k);
 if(!card||card.disabled)return false;
 e.preventDefault();
 if(group==='vs'&&step){card.focus();return true}
 if(main)card.focus?.({preventScroll:true});
 card.onclick();
 return true
}
document.addEventListener('keydown',e=>{
 if(menuKey(e))return;
 if(playing&&e.code==='KeyB'){
  e.preventDefault();if(!e.repeat)showStore();return
 }
 if(playing&&shopping){
  if(e.code==='Escape'){e.preventDefault();resume()}
  return
 }
 if(playing&&e.code==='Tab'){
  e.preventDefault();if(!e.repeat&&(!paused||study))skillBoard();return
 }
 if(playing&&study){
  if(e.code==='Escape'){e.preventDefault();resume();return}
  if(!e.repeat&&/^Digit[1-4]$/.test(e.code)){e.preventDefault();buySkill(Number(e.code.slice(-1))-1)}
  return
 }
 if(e.code==='Escape'){
  if(!playing){if(!$('overlay').hidden)home();return}
  if(!locked&&!paused)pauseGame();
  return
 }
 if(!playing||paused||e.repeat)return;
 if(['Space','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code))e.preventDefault();
 if(practice&&!online&&e.code==='KeyG'){sparring();return}
 if(practice&&!online&&e.code==='KeyN'){
  game.sparAt=0;
  idleBot=!idleBot;banner(idleBot?'БОТ ОСТАНОВЛЕН':'БОТ В БОЮ');return
 }
 if(practice&&!online&&e.code==='KeyT'){
  game.sparAt=0;game.hands=[];game.needles=[];game.c=game.c.filter(b=>!b.summon);game.rounds=[];game.bombs=[];game.zones=[];effects=[];
  for(let a of game.h){
   if(a.hp<=0){a.dead=.001;continue}
   for(let field of ['sleep','root','cloak','dance','taxEnd','creditEnd','focusUntil','exposedEnd','weakEnd','needleEnd','stun','burn','slow','coat','run','safe','fuse','dot','ember','heat','dash','reload','fire','mineNext'])a[field]=0;
   Object.assign(a,motionStart());a.energy=cells(a)*CELL;a.guard=a.guardNext=a.dazed=a.strikeNext=a.flinch=0;a.swing=null;a.beam=a.launch=a.pull=a.hook=null;a.hp=a.max;a.ammo=HEROES[a.type].mag;a.vx=a.vy=a.vz=0;
   a.cd.fill(0);a.gate.fill(0);a.stock=a.stock.map((_,j)=>charges(a,j))
  }
  banner('ЗДОРОВЬЕ И НАВЫКИ ВОССТАНОВЛЕНЫ');return
 }
 pressed.add(e.code);
 const digit=/^(Digit|Numpad)[1-4]$/.test(e.code)?Number(e.code.slice(-1))-1:-1;
 if(digit>=0&&pressed.has('KeyZ')){buySkill(digit);return}
 let k=digit>=0?(game.h[me].type?'qecf':'ecqf')[digit]:{KeyQ:'melee',KeyE:'e',KeyC:'duckTap',[leftGuard?'KeyA':'KeyF']:'guard',KeyR:'reload',KeyV:'melee',Space:'jump',ShiftLeft:'dash',ShiftRight:'dash'}[e.code];
 if(k&&e.altKey&&digit>=0){e.preventDefault();one.ally=true}
 if(k)one[k]=true;
 if(e.code==='KeyP')pauseGame();
});
document.addEventListener('keyup',e=>pressed.delete(e.code));
function rotate(dx,dy){
 let sens=.00227*sensitivity*(1-zoom*.31);
 yaw+=dx*sens;pitch=clamp(pitch-dy*sens,-1.05,1.05)
}
document.addEventListener('mousemove',e=>{if(playing&&!paused&&(locked||fallback&&e.buttons))rotate(e.movementX,e.movementY)});
view.addEventListener('mousedown',e=>{
 if(!playing||paused)return;
 if(!locked&&!fallback){captureMouse();audioOn();return}
 if(e.button===0){firing=true;one.tap=true}
 if(e.button===1){e.preventDefault();one.c=true;one.self=true}
 if(e.button===2)aiming=true
});
document.addEventListener('mouseup',e=>{if(e.button===0)firing=false;if(e.button===2)aiming=false});
view.oncontextmenu=e=>e.preventDefault();
function recenter(){let a=game.h[me];yaw=a.yaw;pitch=a.pitch;zoom=0;resetKeys()}
function begin(type,multi,other=rival()){
 if(!ensureGame())return;
 hush();callFlags={};finalScreen=false;peerGone=false;
 hidePanel();cancelAnimationFrame(frame);
 document.body.classList.add('battle');$('menu').hidden=true;$('toolbar').hidden=true;
 online=multi;if(!multi)me=0;
 game=startGame(type,other);earned=[];idleBot=false;if(multi)practice=false;if(practice){train(game.h[0]);train(game.h[1])}game.fx=[];recenter();playing=true;paused=false;count=multi?180:120;effects=[];feedback=[];
 weight=heave=sway=drift=lowStam=critTime=damageTrail=messageTime=shake=hitTime=pain=pool=lastInput=0;prevTime=performance.now();
 if(!online)captureMouse();
 else if(fallback)view.style.cursor='crosshair';
 frame=requestAnimationFrame(loop)
}
const statHero=()=>{stat('hero_'+game.h[me].type);stat(touch.on?'touch':'desktop')};
function solo(){begin(chosen,false);if(playing){stat(practice?'training':'bot');statHero()}}
function statEnd(){
 const minutes=game.tick/3600;
 if(online){if(game.win!==me)return;stat('net_end_'+(['giveup','timeout'].includes(game.reason)?game.reason:'guard'))}
 else stat(game.win===me?'bot_win':'bot_loss');
 stat('len_'+(minutes<5?0:minutes<10?5:minutes<20?10:20))
}
function conclude(){
 if(finalScreen)return;
 if(!practice)statEnd();
 leaveBoard();finalScreen=true;playing=false;paused=false;resetKeys();held(false);
 cancelAnimationFrame(frame);
 if(document.pointerLockElement)document.exitPointerLock();
 const won=game.win===me,victor=game.h[game.win],hero=HEROES[victor.type],clock=digits(game.tick/3600)+':'+digits((game.tick/60)%60);
 const rows=[
  ['Уровень',a=>a.level],['Убийства / смерти',a=>a.kills+' / '+a.deaths],
  ['Лучшая серия',(a,q)=>q.longest],['Добито крипов',a=>a.cs],['Перехвачено сфер',a=>a.denies],
  ['Добыто душ',a=>a.souls],['Урон по герою',(a,q)=>q.duel],['Урон по стражу',(a,q)=>q.siege],
  ['Получено урона',(a,q)=>q.received],['Точность оружия',(a,q)=>q.shots?Math.round(q.hits*100/q.shots)+'%':'—'],
  ['Парирования',(a,q)=>q.parries]
 ];
 const winnerColor=FLAG[game.win],side=SIDES[game.win];
 const why=game.reason==='giveup'?'Капитуляция':game.reason==='timeout'?'Истекло время переподключения':'Страж разрушен';
 const resultTitle=won?'Победа':'Поражение';
 const renderValue=v=>typeof v==='string'&&/^[0-9 /%—]+$/.test(v)?v:priceTag(Math.max(0,Math.round(Number(v)||0)));
 const summary=rows.map(([label,score])=>'<tr><th scope="row">'+label+'</th>'+game.h.map(a=>'<td>'+renderValue(score(a,game.book[a.t]))+'</td>').join('')+'</tr>').join('');
 const names=game.h.map(a=>'<th scope="col" style="color:'+FLAG[a.t]+'">'+(a.t===game.win?'★ ':'')+HEROES[a.type].name+(a.t===me?' · ты':'')+'</th>').join('');
 const equips=game.h.map(a=>'<div class="loadout"><strong style="color:'+FLAG[a.t]+'">'+HEROES[a.type].name+'</strong>'+Array.from({length:8},(_,j)=>{
  const it=goods[a.bag[j]];
  return it&&it.name?'<span class="stamp" style="--metal:'+tints[it.cat]+'" title="'+it.name+' · '+it.desc+'">'+ico(it.id)+'</span>':'<i></i>'
 }).join('')+'</div>').join('');
 const particles=Array.from({length:40},(_,i)=>'<i style="left:'+(i*61%100)+'%;animation-delay:-'+((17*i)%49)/10+'s;animation-duration:'+(3+i%5*.43)+'s"></i>').join('');
 $('dialog').classList.add('results6');
 $('dialog').innerHTML='<div class="finish" style="--flag:'+winnerColor+'"><div class="champion face'+victor.type+'"></div><div class="embers">'+particles+'</div><div class="laurel"><div class="crest">'+(won?'★':'◆')+'　'+why+'</div><h2>'+resultTitle+'</h2><div class="winner"><small>Победитель</small><strong>'+hero.name+'</strong><span>'+side+'</span></div></div><div class="ledger"><div class="receiptTitle"><h3>Итоги дуэли</h3><span>'+clock+'　 /　 Волн　'+Number(game.wave)+'</span></div><table><thead><tr><th>Статистика</th>'+names+'</tr></thead><tbody>'+summary+'</tbody></table><div class="itemsFinal">'+equips+'</div><div class="pair">'+btn('out','В меню')+btn('again',online?'Реванш':'Ещё бой','main')+'</div></div></div>';
 $('overlay').hidden=false;
 $('out').onclick=home;
 $('again').onclick=()=>{if(online){if(!peerGone)wireSend?.({op:'rematch'})}else solo()};
 finaleSound(won)
}
function input(){
 const k=s=>pressed.has(s)?1:0;
 if(paused)return {...blank(me),yaw,pitch};
 let m={op:'input',yaw,pitch,x:k('KeyD')-k(leftGuard?'KeyF':'KeyA'),z:k('KeyW')-k('KeyS'),zoom:aiming,fire:firing,hold:pressed.has('KeyQ'),duck:pressed.has('KeyC'),...one};
 one={};return m
}
function smooth(g,now){
 if(!online||!latest)return g;
 const t=clamp((now-latest.at)/50,0,1);
 function interpolate(a,old){
  if(!old||!old.hp||!a.hp||dist(a,old)>3)return a;
  let m={...a};
  for(let k of ['x','y','z','step'])m[k]=mix(old[k],a[k],t);
  return m;
 }
 return {...g,h:g.h.map((a,i)=>interpolate(a,latest.prev.h[i])),c:g.c.map(a=>interpolate(a,latest.prev.c.find(m=>m.id===a.id)))}
}
function loop(now){
 if(!playing)return;
 frame=requestAnimationFrame(loop);
 let dt=clamp((now-prevTime)/1000,0,.2);prevTime=now;
 if(!online&&paused)return;
 const k=s=>pressed.has(s)?1:0;
 if(!paused)rotate((k('ArrowRight')-k('ArrowLeft'))*dt*1050,(k('ArrowDown')-k('ArrowUp'))*dt*650);
 zoom=mix(zoom,aiming?1:0,min(1,dt*17));
 if(shopping&&shopVersion!==versionOf(game.h[me]))paintMarket();
 if(study&&boardVersion!==[game.h[me].souls,game.h[me].ap,game.h[me].ranks.join('')].join('/'))drawBoard();
 if(online){
  if(networkHold)return;
  // Клавиши уходят сразу, поворот камеры через сервер — до 30 раз в секунду: входящие сообщения сервера считаются в лимит.
  // Раз в 150 мс повтор: после 350 мс тишины сервер отпускает клавиши.
  const pulse=Object.keys(one).length>0,passed=now-lastInput;
  if(pulse||passed>16){
   const i=input();i.op='input';const {yaw:a,pitch:b,...keys}=i,key=JSON.stringify(keys),look=a+'/'+b;
   if(pulse||key!==lastKey||passed>150||look!==lastLook&&passed>(direct?16:30)){wireSend?.(i);lastInput=now;lastKey=key;lastLook=look}
  }
 }else{
  pool+=dt;
  while(pool>=TICK){
   pool-=TICK;
   if(count>0){if(--count===0)processFx([['wave',1]]);continue}
   let i=input();i.fire=i.fire||i.tap;
   timeStep(game,practice&&idleBot?[i,sparInput()]:[i]);processFx(game.fx);game.fx=[];
   if(game.win!==-1)break;
  }
 }
 if(!playing)return;
 const visible=smooth(game,now),player={...visible.h[me],yaw,pitch};
 visible.h[me]=player;
 let camera=cameraFor(player,yaw,pitch,zoom);
 physicalCamera(camera,player,dt,now*.001);
 draw(visible,camera,me,effects,now*.001);hud(visible,camera,me,now*.001);
 messageTime=max(0,messageTime-dt);shake*=Math.exp(-25*dt);pain=max(0,pain-dt*1.85);hitTime=max(0,hitTime-dt);
 for(let f of [...effects,...feedback,...earned])f.age+=dt;
 earned=earned.filter(f=>f.age<1.6);effects=effects.filter(f=>f.age<f.life);feedback=feedback.filter(f=>f.age<.64);
 if(game.win!==-1)conclude()
}
$('how').onclick=help;$('net').onclick=network;
for(let n=0;n<4;n++)$('pick'+n).onclick=()=>{choose(n);tone([144,436,663,221][n],141,.19)};
$('rival').onclick=roster;
$('training').onclick=()=>{touch.fullscreen();audioOn();touch.gate(()=>{practice=true;disconnect();solo()})};
$('bot').onclick=()=>{touch.fullscreen();audioOn();touch.gate(()=>{practice=false;disconnect();solo()})};
$('audio').onclick=()=>{
 muted=!muted;$('audio').classList.toggle('silent',muted);$('audio').title=muted?'Включить звук':'Выключить звук';
 if(!muted){audioOn();chime()}else hush();keepPrefs()
};
$('wide').onclick=async()=>{if(touch.barsShown()){touch.gate(()=>{});return}try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('wide').title='Нажми F11 для полного экрана'}};
loadPrefs();choose(0);
$('exit').onclick=()=>{location.href='../../'};
setRoom(roomCode());
if(roomCode())network();


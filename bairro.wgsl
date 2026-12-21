// B13 | renderização direta das superfícies do piloto em WebGPU.
// Os atributos CUSTOM0, CUSTOM1 e CUSTOM2 vêm da mesma malha usada pelo Godot.
struct Camera {
  right:vec4f, up:vec4f, back:vec4f, eye:vec4f,
  clip:vec4f, sx:vec4f, sy:vec4f, sun:vec4f, center:vec4f, params:vec4f
}
@group(0) @binding(0) var<uniform> cam:Camera;
@group(0) @binding(1) var smp:sampler;
@group(0) @binding(2) var atlas:texture_2d<f32>;
@group(0) @binding(3) var tokens:texture_2d<f32>;
@group(0) @binding(4) var bark:texture_2d<f32>;
@group(0) @binding(5) var branch:texture_2d<f32>;
@group(0) @binding(6) var leaves:texture_2d<f32>;
@group(0) @binding(7) var aspen:texture_2d<f32>;
@group(0) @binding(8) var rooms:texture_2d<f32>;
@group(0) @binding(9) var clouds:texture_2d<f32>;
@group(1) @binding(0) var shadow:texture_depth_2d;
@group(1) @binding(1) var cmp:sampler_comparison;
struct Vertex {
  @location(0) p:vec3f, @location(1) n:vec3f, @location(2) uv:vec2f,
  @location(3) paint:vec4f, @location(4) room:vec4f, @location(5) frame:vec2f,
  @location(6) x:vec4f, @location(7) y:vec4f, @location(8) z:vec4f, @location(9) tint:vec4f
}
struct Pixel {
  @builtin(position) pos:vec4f, @location(0) world:vec3f, @location(1) n:vec3f, @location(2) uv:vec2f,
  @location(3) @interpolate(flat) paint:vec4f, @location(4) room:vec4f, @location(5) frame:vec2f,
  @location(6) @interpolate(flat) kind:f32
}
fn lightSpace(w:vec3f)->vec4f {
  let v=w-cam.center.xyz;
  return vec4f(dot(v,cam.sx.xyz)/cam.center.w,dot(v,cam.sy.xyz)/cam.center.w,0.5-dot(v,cam.sun.xyz)/320.,1.);
}
fn transform(a:Vertex)->Pixel {
  let m=transpose(mat3x3f(a.x.xyz,a.y.xyz,a.z.xyz));
  let root=vec3f(a.x.w,a.y.w,a.z.w);
  var p=a.p;
  if a.tint.w==6. {
    let wave=sin(dot(root.xz,vec2f(.63,.37))-cam.params.x*1.8);
    p.x+=.026*wave*a.uv.y;
    p*=1.-smoothstep(cam.params.y-3.,cam.params.y,distance(root,cam.eye.xyz));
  }
  var o:Pixel;
  o.world=m*p+root;
  o.n=normalize(m*(a.n/max(vec3f(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])),vec3f(1e-8))));
  o.uv=a.uv;
  o.paint=vec4f(a.paint.xyz*a.tint.rgb,a.paint.w);
  o.room=a.room;
  o.frame=a.frame;
  o.kind=a.tint.w;
  return o;
}
@vertex fn mainVS(a:Vertex)->Pixel {
  var o=transform(a);
  let v=o.world-cam.eye.xyz;
  let d=-dot(v,cam.back.xyz);
  o.pos=vec4f(dot(v,cam.right.xyz)*cam.clip.x,dot(v,cam.up.xyz)*cam.clip.y,(d-cam.clip.z)*cam.clip.w,d);
  return o;
}
@vertex fn shadowVS(a:Vertex)->Pixel {
  var o=transform(a);
  o.pos=lightSpace(o.world);
  return o;
}
fn plant(t:f32,uv:vec2f,dx:vec2f,dy:vec2f)->vec4f {
  if t==1. {return textureSampleGrad(tokens,smp,uv,dx,dy);}
  if t==2. {return textureSampleGrad(bark,smp,uv,dx,dy);}
  if t==3. {return textureSampleGrad(branch,smp,uv,dx,dy);}
  if t==4. {return textureSampleGrad(leaves,smp,uv,dx,dy);}
  return textureSampleGrad(aspen,smp,uv,dx,dy);
}
@fragment fn shadowFS(i:Pixel) {
  let dx=dpdx(i.uv);
  let dy=dpdy(i.uv);
  if i.kind>0. && i.kind<6. && plant(i.kind,i.uv,dx,dy).a<.5 {discard;}
  if i.kind==0. && abs(i.paint.w)>=257. {discard;}
}
fn visibility(world:vec3f, n:vec3f)->f32 {
  let q=lightSpace(world+n*.022);
  let border=max(abs(q.x),abs(q.y));
  if border>=1. {return 1.;}
  let uv=q.xy*vec2f(.5,-.5)+.5;
  let depth=q.z-.00022;
  var s=textureSampleCompareLevel(shadow,cmp,uv,depth);
  if distance(world,cam.eye.xyz)<24. {
    let delta=vec2f(.45,.23)/vec2f(textureDimensions(shadow));
    let perp=vec2f(-delta.y,delta.x);
    s=(s+textureSampleCompareLevel(shadow,cmp,uv+delta,depth)
      +textureSampleCompareLevel(shadow,cmp,uv-delta,depth)
      +textureSampleCompareLevel(shadow,cmp,uv+perp,depth)
      +textureSampleCompareLevel(shadow,cmp,uv-perp,depth))*.2;
  }
  return mix(s,1.,smoothstep(.84,1.,border));
}
const alternate=array<i32,27>(40,41,-1,-1,42,43,44,3,45,46,47,48,49,39,-1,-1,50,51,52,53,54,55,56,57,58,59,15);
const third=array<i32,27>(-1,32,-1,-1,2,-1,-1,-1,-1,-1,35,-1,-1,-1,-1,-1,-1,34,-1,14,-1,-1,-1,-1,-1,-1,-1);
fn lum(v:vec3f)->f32 {return dot(v,vec3f(.2126,.7152,.0722));}
fn finishColor(paint:vec4f,periodic:vec2f,dx:vec2f,dy:vec2f)->vec3f {
  let code=max(abs(paint.w)-1.,0.)%256.;
  let layer=step(128.,code);
  var slot=code%64.;
  if paint.w>0. && (slot==5. || slot==35.) {slot=10.;}
  let seed=fract(dot(paint.rgb,vec3f(11.79,29.31,71.73))+.19*slot);
  var tile=slot;
  var period=periodic;
  if layer>0. && slot<27. {
    let j=u32(slot);
    if third[j]>=0 {
      if seed>=.333333 {tile=f32(select(alternate[j],third[j],seed>=.666667));}
    } else if alternate[j]>=0 && seed>=.5 {tile=f32(alternate[j]);}
  } else if layer==0. {
    if tile==12. {tile=9.;}
    if tile==21. {tile=20.;}
    if tile==34. {tile=16.;}
    if tile==43. {period*=3.;}
  }
  let cell=vec2f(tile%8.,floor(tile/8.)+layer*8.);
  let scale=vec2f(1./1024.,1./2048.);
  let uv=(cell*128.+8.+112.*fract(period))*scale;
  let far=smoothstep(4.,8.,112.*max(length(dx),length(dy)));
  var photo=textureSampleGrad(atlas,smp,uv,dx*112.*scale,dy*112.*scale).rgb;
  if far>0. {photo=mix(photo,textureSampleLevel(atlas,smp,(cell+.5)*128.*scale,7.).rgb,far);}
  if slot==43. {return lum(photo)*vec3f(.6,.742,.424);}
  if slot>=55. && slot<=58. {return photo;}
  let base=sqrt(max(vec3f(0.),mix(vec3f(lum(paint.rgb)),paint.rgb,.72)));
  return base*lum(photo)*select(1.,.91,slot>=40. && slot<55. && slot%4.<3.);
}

const depths=array<f32,21>(2.15,2.55,2.55,3.30,2.70,3.15,2.15,3.30,2.85,3.50,2.75,3.10,3.30,2.85,3.15,3.00,3.30,4.25,2.80,3.10,3.15);
// Interseção do olhar com a caixa virtual atrás da janela, com as mesmas faces do atlas.
fn interior(i:Pixel,v:vec3f,dist:f32,base:vec3f)->vec3f {
  let id=i32(i.room.z)-1;
  if id<0 || id>=21 || dist>65. {return base;}
  var z=depths[id];
  let code=i32(i.room.w);
  var variant=clamp(code-1,0,2);
  var aspect=1.;
  if code>=4 {
    z=f32((code-4)/3)/256.;
    variant=(code-4)%3;
    aspect=fract(i.room.z)/max(.0001,.5-fract(i.room.z));
  }
  let yaw=i.frame.x-4.14159265;
  let n=select(normalize(i.n),vec3f(sin(yaw),0.,cos(yaw)),i.frame.x>.5);
  let h=normalize(vec3f(n.z,0.,-n.x));
  let slope=dot(v,n);
  let ray=vec3f(-dot(v,h),-dot(v,cross(n,h))*aspect,max(.015,slope));
  var p=vec3f(2.*i.room.x-1.,1.-2.*i.room.y,i.frame.y);
  if p.z<0. {p-=ray*(p.z/ray.z);}
  if p.z>=z || any(abs(p.xy)>vec2f(1.0001)) {return base;}
  let travel=(vec2f(1.)-sign(ray.xy)*p.xy)/max(abs(ray.xy),vec2f(.00001));
  let back=(z-p.z)/ray.z;
  let hit=p+ray*min(back,min(travel.x,travel.y));
  var face=4;
  var uv=vec2f(1.+hit.x,1.-hit.y)*.5;
  if travel.x<min(back,travel.y) {
    face=select(0,1,ray.x>=0.);
    uv.x=hit.z/z;
  } else if travel.y<back {
    face=select(2,3,ray.y>=0.);
    uv.y=hit.z/z;
  }
  if variant==2 {
    if face<2 {face=1-face;} else {uv.x=1.-uv.x;}
  }
  let index=6*(2*id+variant%2)+face;
  let coord=(vec2f(f32(index%16),f32(index/16))*160.+16.5+127.*clamp(uv,vec2f(0.),vec2f(1.)))/2560.;
  let color=textureSampleLevel(rooms,smp,coord,clamp(log2(dist/8.),0.,3.)).rgb;
  return mix(base,color*(.86+.14*fract(i.room.w)),.86*smoothstep(.14,.7,slope)*(1.-smoothstep(35.,65.,dist)));
}
@fragment fn mainFS(i:Pixel,@builtin(front_facing) front:bool)->@location(0) vec4f {
  let v=cam.eye.xyz-i.world;
  let dist=length(v);
  let view=v/max(.0001,dist);
  var n=normalize(i.n);
  let uv=select(i.uv,i.world.xz,abs(n.y)>.86 && i.world.y<.2)/1.3;
  let dx=dpdx(uv);
  let dy=dpdy(uv);
  let tx=dpdx(i.uv);
  let ty=dpdy(i.uv);
  var base=vec3f(.0);
  var glass=0.;
  if i.kind==0. {
    let code=max(0.,abs(i.paint.w)-1.);
    if code>=256. {
      let px=vec2u(i.pos.xy);
      if ((px.x+px.y*3u)%8u)>=3u {discard;}
      base=vec3f(.63,.72,.77);
      glass=1.;
    } else if i.room.z>0. {
      base=interior(i,view,dist,sqrt(max(i.paint.rgb,vec3f(0.))));
    } else {
      base=finishColor(i.paint,uv,dx,dy);
      if (code%128.)>=64. {
        let sky=mix(vec3f(.28,.36,.45),vec3f(.49,.69,.87),smoothstep(-.18,.6,reflect(-view,n).y));
        base=mix(base,sky,.35+.4*pow(1.-clamp(dot(n,view),0.,1.),4.));
        glass=1.;
      }
    }
    base*=.93;
  } else if i.kind==6. {
    base=mix(vec3f(.32,.37,.23),vec3f(.52,.57,.34),i.uv.y);
    n=vec3f(0.,1.,0.);
  } else {
    let albedo=plant(i.kind,i.uv,tx,ty);
    if albedo.a<.5 {discard;}
    base=albedo.rgb;
    if i.kind>=3. && !front {n=-n;}
  }
  var sun=max(0.,dot(n,cam.sun.xyz));
  if i.kind>=3. && i.kind<=5. {sun=.35+.65*abs(dot(n,cam.sun.xyz));}
  let lit=visibility(i.world,n);
  let ambient=mix(vec3f(.49,.47,.435),vec3f(.68,.75,.83),n.y*.5+.5);
  let direct=vec3f(.98,.92,.83)*sun*lit;
  let spec=pow(max(0.,dot(reflect(-cam.sun.xyz,n),view)),48.)*lit*glass;
  // Compensa a diferença de exposição da saída sRGB do Godot.
  // A curva suaviza a saturação das fachadas claras ao sol.
  let exposure=select(1.43,1.23,i.kind>=2.);
  let litColor=base*sqrt(ambient*ambient+direct)*exposure+spec*.23;
  let excess=max(litColor-vec3f(.78),vec3f(0.));
  let color=min(litColor,vec3f(.78))+excess/(1.+excess*3.7);
  let fog=1.-exp(-dist*.0024);
  return vec4f(mix(color,vec3f(.776,.843,.89),fog),1.);
}
@vertex fn screen(@builtin(vertex_index) k:u32)->@builtin(position) vec4f {
  return vec4f(f32((k<<1u)&2u)*2.-1.,f32(k&2u)*2.-1.,1.,1.);
}
@fragment fn sky(@builtin(position) p:vec4f)->@location(0) vec4f {
  let uv=p.xy/cam.params.zw;
  let ray=normalize(cam.right.xyz*((uv.x*2.-1.)/cam.clip.x)+cam.up.xyz*((1.-uv.y*2.)/cam.clip.y)-cam.back.xyz);
  let y=max(0.,ray.y);
  let base=mix(vec3f(.79,.86,.92),vec3f(.45,.68,.85),sqrt(y));
  let q=ray.xz/max(y,.13)*vec2f(.21,.77)+vec2f(.51,.53);
  let cloud=textureSample(clouds,smp,q).r*smoothstep(.13,.27,y);
  return vec4f(mix(base,vec3f(.97,.975,.98),cloud*.88),1.);
}

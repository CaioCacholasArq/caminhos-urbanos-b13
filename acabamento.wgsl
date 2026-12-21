// Contraste de contato derivado da profundidade. Todas as amostras estão em metros.
@group(0) @binding(0) var image:texture_2d<f32>;
@group(0) @binding(1) var depth:texture_depth_2d;
@group(0) @binding(2) var<uniform> camera:array<vec4f,10>;
@vertex fn screen(@builtin(vertex_index) k:u32)->@builtin(position) vec4f {
  return vec4f(f32((k<<1u)&2u)*2.-1.,f32(k&2u)*2.-1.,0.,1.);
}
fn meters(p:vec2i)->f32 {
  let q=clamp(p,vec2i(0),vec2i(textureDimensions(depth))-1);
  return camera[4].z/max(.000001,1.-textureLoad(depth,q,0)/camera[4].w);
}
@fragment fn shade(@builtin(position) p:vec4f)->@location(0) vec4f {
  let uv=vec2i(p.xy);
  let rgb=textureLoad(image,uv,0).rgb;
  let z=meters(uv);
  var occlusion=0.;
  if z<45. {
    let r=clamp(.12*camera[9].w*camera[4].y/z,2.,38.);
    let axes=array<vec2f,6>(vec2f(.22,0.),vec2f(0.,.22),vec2f(.48,.48),vec2f(-.48,.48),vec2f(.94,.32),vec2f(-.32,.94));
    for(var k=0;k<6;k++) {
      let delta=vec2i(round(axes[k]*r));
      let a=z-meters(uv+delta);
      let b=z-meters(uv-delta);
      let range=1.-smoothstep(.23,.92,max(abs(a),abs(b)));
      occlusion+=range*smoothstep(.012,.13,a+b);
    }
    occlusion*=.068*(1.-smoothstep(28.,45.,z));
  }
  return vec4f(rgb*(1.-occlusion),1.);
}

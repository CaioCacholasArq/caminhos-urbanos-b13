'use strict';
// B13 10.38 | o canvas de controles permanece com o Godot. A cena em 3D
// é desenhada diretamente no segundo canvas com vértices e instâncias do piloto.
(() => {
const files=['atlas.png','tokens.png','casca.webp','galhos.webp','folhas.webp','arvore.webp','salas.webp','nuvens.png'];
const canvas=document.getElementById('gpu');
const mode=new URLSearchParams(location.search).get('render');
const notice=document.getElementById('renderer');
const effects=document.getElementById('ambient');
const buffers=new Map(), batches=new Map();
let active=[],device,ctx,fmt,base,shade,depth,color,gbuffer,shadowView,ao,shadowPass,worldPass,skyPass;
let uniforms,planes,post,valid=false,dirty=true,width=0,height=0;
const camera=new Float32Array(40);
const stats=window.b13Stats={mode:'WebGL 2',triangles:0,calls:0,frames:0,shadows:0};
window.b13GPU=false;
function fallback(reason) {
  document.getElementById('gl-mode').setAttribute('aria-current','true');
  document.getElementById('gpu-mode').removeAttribute('aria-current');
  const use=window.b13GPU;
  window.b13GPU=valid=false;
  canvas.hidden=true;
  effects.parentElement.hidden=true;
  stats.mode='WebGL 2';
  notice.textContent=reason;
  if(use)document.getElementById('current-api').textContent=stats.mode;
  if(device){const old=device;device=null;old.destroy();}
  buffers.clear();batches.clear();active=[];
}
function guard(fn) {
  return (...args)=>{
    if(!valid)return;
    try{fn(...args)}catch(e){console.error('B13 WebGPU',e);fallback('Falha no desenho WebGPU. '+e.message)}
  };
}
function unpack(str,Type=Float32Array) {
  if(!str)return new Type(0);
  if(Uint8Array.fromBase64) {
    const data=Uint8Array.fromBase64(str);
    return new Type(data.buffer,data.byteOffset,data.byteLength/Type.BYTES_PER_ELEMENT);
  }
  const binary=atob(str),b=new Uint8Array(binary.length);
  for(let i=0;i<b.length;i++)b[i]=binary.charCodeAt(i);
  return new Type(b.buffer);
}
function upload(data,usage) {
  const b=device.createBuffer({size:data.byteLength,usage,mappedAtCreation:true});
  new data.constructor(b.getMappedRange()).set(data);
  b.unmap();
  return b;
}
window.b13Surface=guard((id,j,P,N,U,A,B,C,I)=>{
  const p=unpack(P),n=unpack(N),uv=unpack(U),a=unpack(A),b=unpack(B),c=unpack(C);
  const index=unpack(I,Uint32Array),count=p.length/3;
  if(!count||n.length!==p.length)throw Error('Superfície sem normais '+id);
  const data=new Float32Array(count*18);
  for(let v=0;v<count;v++){
    const h=18*v;
    for(let k=0;k<3;k++){data[h+k]=p[3*v+k];data[h+3+k]=n[3*v+k];}
    data[h+6]=uv[v*2]||0;data[h+7]=uv[v*2+1]||0;
    if(a.length===count*4)for(let k=0;k<4;k++)data[h+8+k]=a[v*4+k];
    if(b.length)for(let k=0;k<4;k++)data[h+12+k]=b[v*4+k];
    if(c.length){data[h+16]=c[v*2];data[h+17]=c[v*2+1];}
  }
  if(!buffers.has(id))buffers.set(id,[]);
  buffers.get(id)[j]={vb:upload(data,GPUBufferUsage.VERTEX),ib:index.length?upload(index,GPUBufferUsage.INDEX):null,count:index.length||count};
});
window.b13Batch=guard((id,description,bytes)=>{
  const [mesh,count,mats,cast,t,colors,bounds,custom]=JSON.parse(description);
  const rows=unpack(bytes),stride=12+4*(colors+custom);
  const data=new Float32Array(count*16);
  if(rows.length && rows.length!==count*stride)throw Error('Tamanho de lote inválido');
  for(let i=0;i<count;i++){
    const offset=i*16,start=i*stride;
    if(!rows.length)data.set(t,offset);
    else for(let k=0;k<12;k+=4)for(let j=0;j<4;j++){
      data[offset+k+j]=t[k]*rows[start+j]+t[k+1]*rows[start+4+j]+t[k+2]*rows[start+8+j]+(j===3?t[k+3]:0);
    }
    for(let j=0;j<3;j++)data[offset+12+j]=colors?rows[start+12+j]:1;
  }
  batches.get(id)?.parts.forEach(p=>p.instance.destroy());
  const parts=buffers.get(mesh).map((surface,j)=>{
    for(let i=15;i<data.length;i+=16)data[i]=mats[j];
    return {...surface,instance:upload(data,GPUBufferUsage.VERTEX),kind:mats[j]};
  });
  batches.set(id,{id,parts,bounds,cast,count});
  if(cast)dirty=true;
});
window.b13Visible=guard(list=>{
  const ids=new Set(unpack(list,Uint32Array));
  for(const [key,batch] of batches)if(!ids.has(key)){
    batch.parts.forEach(s=>s.instance.destroy());
    batches.delete(key);if(batch.cast)dirty=true;
  }
  active=Array.from(batches.values());
});
window.b13Sun=guard((basis,radius)=>{
  const axes=unpack(basis);
  for(let j=0;j<3;j++)camera.set(axes.subarray(3*j,3*j+3),20+4*j);
  camera[37]=radius;
});
function group(layout,resources){
  return device.createBindGroup({layout,entries:resources.map((resource,binding)=>({resource,binding}))});
}
function target(format,w,h) {
  return device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
}
function resize(){
  const ratio=Math.min(1,device.limits.maxTextureDimension2D/Math.max(innerWidth,innerHeight));
  const w=Math.max(1,Math.floor(innerWidth*ratio)),h=Math.max(1,Math.floor(innerHeight*ratio));
  if(w===width&&h===height)return;
  width=canvas.width=w;height=canvas.height=h;
  camera[38]=w;camera[39]=h;
  depth?.destroy();color?.destroy();
  depth=target('depth32float',w,h);color=target(fmt,w,h);
  gbuffer=color.createView();
  post=group(ao.getBindGroupLayout(0),[gbuffer,depth.createView(),{buffer:uniforms}]);
}
function outside(box,p){
  const x=box[0]-camera[12],y=box[1]-camera[13],z=box[2]-camera[14];
  return x*p[0]+y*p[1]+z*p[2]+box[3]*Math.abs(p[0])+box[4]*Math.abs(p[1])+box[5]*Math.abs(p[2])<-.5;
}
function drawList(pass,light){
  let last=null;
  for(const {parts,bounds,cast,count} of active){
    if(light){
      if(!cast || Math.abs(bounds[0]-camera[32])>bounds[3]+115 || Math.abs(bounds[2]-camera[34])>bounds[5]+115)continue;
    }else if(cast===3||planes.some(p=>outside(bounds,p)))continue;
    for(const {vb,ib,instance,kind,count:size} of parts){
      const pipe=(light?shadowPass:worldPass)[kind>=2?1:0];
      if(last!==pipe){pass.setPipeline(pipe);last=pipe;}
      pass.setVertexBuffer(0,vb);pass.setVertexBuffer(1,instance);
      if(ib){pass.setIndexBuffer(ib,'uint32');pass.drawIndexed(size,count);}
      else pass.draw(size,count);
      if(!light){stats.calls++;stats.triangles+=count*size/3;}
    }
  }
}
const clearDepth=view=>({view,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'});
const clearColor=view=>({view,clearValue:[.76,.83,.91,1],loadOp:'clear',storeOp:'store'});
window.b13Draw=guard((basis,fov,near,far)=>{
  resize();
  const axes=unpack(basis);
  for(let j=0;j<4;j++)camera.set(axes.subarray(j*3,j*3+3),j*4);
  const fy=1/Math.tan(fov*Math.PI/360);
  camera.set([fy*height/width,fy,near,far/(far-near)],16);
  camera[36]=performance.now()*.001;
  planes=[0,0,1,1].map((axis,i)=>[0,1,2].map(k=>-camera[8+k]+(i%2?1:-1)*camera[axis*4+k]*camera[16+axis]));
  if(!camera[35]||Math.abs(camera[12]-camera[32])>8||Math.abs(camera[14]-camera[34])>8){
    camera.set([Math.round(camera[12]/8)*8,0,Math.round(camera[14]/8)*8,68],32);
    dirty=true;
  }
  device.queue.writeBuffer(uniforms,0,camera);
  const encoder=device.createCommandEncoder();
  if(dirty){
    const shadow=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:clearDepth(shadowView)});
    shadow.setBindGroup(0,base);
    drawList(shadow,true);shadow.end();dirty=false;stats.shadows++;
  }
  const view=ctx.getCurrentTexture().createView();
  const pass=encoder.beginRenderPass({colorAttachments:[clearColor(effects.checked?gbuffer:view)],depthStencilAttachment:clearDepth(depth.createView())});
  pass.setBindGroup(0,base);
  pass.setBindGroup(1,shade);
  stats.calls=stats.triangles=0;
  drawList(pass,false);
  pass.setPipeline(skyPass);pass.draw(3);pass.end();
  if(effects.checked){
    const finish=encoder.beginRenderPass({colorAttachments:[clearColor(view)]});
    finish.setPipeline(ao);finish.setBindGroup(0,post);finish.draw(3);finish.end();
  }
  device.queue.submit([encoder.finish()]);
  stats.frames++;
  if(stats.frames===1)console.info('B13 WEBGPU PRIMEIRO QUADRO',stats.triangles,stats.calls,width,height);
});

async function get(path){
  const response=await fetch(path);
  if(!response.ok)throw Error('Arquivo indisponível '+path);
  return response;
}
async function shader(name){
  const module=device.createShaderModule({code:await (await get(name)).text(),label:name});
  if(module.getCompilationInfo){
    const info=await module.getCompilationInfo();
    const errors=info.messages.filter(m=>m.type==='error');
    if(errors.length)throw Error(name+' '+errors.map(e=>e.lineNum+' '+e.message).join(' / '));
  }
  return module;
}
async function texture(file,mip,sampler){
  const bitmap=await createImageBitmap(await (await get(file)).blob(),{colorSpaceConversion:'none'});
  const {width:w,height:h}=bitmap;
  const count=Math.min(8,1+Math.floor(Math.log2(Math.min(w,h))));
  const tex=device.createTexture({label:file,size:[w,h],format:'rgba8unorm',mipLevelCount:count,
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
  device.queue.copyExternalImageToTexture({source:bitmap},{texture:tex},[w,h]);
  bitmap.close();
  const encoder=device.createCommandEncoder();
  const level=i=>tex.createView({baseMipLevel:i,mipLevelCount:1});
  for(let i=1;i<count;i++){
    const pass=encoder.beginRenderPass({colorAttachments:[clearColor(level(i))]});
    pass.setPipeline(mip);pass.setBindGroup(0,group(mip.getBindGroupLayout(0),[level(i-1),sampler]));
    pass.draw(3);pass.end();
  }
  device.queue.submit([encoder.finish()]);
  return tex.createView();
}
async function setup(){
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter)throw Error('Nenhum adaptador WebGPU disponível.');
  device=await adapter.requestDevice();
  device.lost.then(info=>{if(info.reason!=='destroyed')fallback('Dispositivo WebGPU desconectado.');});
  device.addEventListener('uncapturederror',event=>{
    console.error('B13 WebGPU',event.error.message);
    fallback('O navegador interrompeu o WebGPU. '+event.error.message.slice(0,100));
  });
  ctx=canvas.getContext('webgpu');
  fmt=navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({device,format:fmt,alphaMode:'opaque'});
  device.pushErrorScope('validation');
  const [module,postModule]=await Promise.all([shader('bairro.wgsl'),shader('acabamento.wgsl')]);
  const fragment=GPUShaderStage.FRAGMENT;
  const common=device.createBindGroupLayout({entries:[
    {binding:0,visibility:fragment|GPUShaderStage.VERTEX,buffer:{}},
    {binding:1,visibility:fragment,sampler:{}},
    ...files.map((_,i)=>({binding:i+2,visibility:fragment,texture:{}}))
  ]});
  const light=device.createBindGroupLayout({entries:[
    {binding:0,visibility:fragment,texture:{sampleType:'depth'}},
    {binding:1,visibility:fragment,sampler:{type:'comparison'}}
  ]});
  const layout=groups=>device.createPipelineLayout({bindGroupLayouts:groups});
  const full=layout([common,light]),simple=layout([common]);
  const attributes=(format,offset,shaderLocation)=>({format,offset,shaderLocation});
  const buffers=[
    {arrayStride:72,attributes:[attributes('float32x3',0,0),attributes('float32x3',12,1),attributes('float32x2',24,2),
      attributes('float32x4',32,3),attributes('float32x4',48,4),attributes('float32x2',64,5)]},
    {arrayStride:64,stepMode:'instance',attributes:[0,1,2,3].map(i=>attributes('float32x4',16*i,i+6))}
  ];
  const scene=(isShadow,cullMode)=>device.createRenderPipelineAsync({
    layout:isShadow?simple:full,vertex:{module,entryPoint:isShadow?'shadowVS':'mainVS',buffers},
    fragment:{module,entryPoint:isShadow?'shadowFS':'mainFS',targets:isShadow?[]:[{format:fmt}]},
    primitive:{frontFace:'cw',cullMode},
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less',depthBiasSlopeScale:isShadow?1.4:0}
  });
  const fullscreen=(m,entryPoint,format,opts={})=>device.createRenderPipelineAsync({
    layout:'auto',vertex:{module:m,entryPoint:'screen'},fragment:{module:m,entryPoint,targets:[{format}]},...opts
  });
  const tiny=device.createShaderModule({code:`
    @group(0) @binding(0) var src:texture_2d<f32>;
    @group(0) @binding(1) var s:sampler;
    @vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
      return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0.,1.);
    }
    @fragment fn down(@builtin(position) p:vec4f)->@location(0) vec4f {
      return textureSample(src,s,p.xy/vec2f(textureDimensions(src)/2u));
    }`});
  const sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:4});
  const mip=await fullscreen(tiny,'down','rgba8unorm');
  const variants=shadow=>Promise.all(['back','none'].map(c=>scene(shadow,c)));
  let views;
  [worldPass,shadowPass,skyPass,ao,views]=await Promise.all([
    variants(false),variants(true),
    fullscreen(module,'sky',fmt,{layout:full,depthStencil:{format:'depth32float',depthWriteEnabled:false,depthCompare:'less-equal'}}),
    fullscreen(postModule,'shade',fmt),Promise.all(files.map(f=>texture(f,mip,sampler)))
  ]);
  uniforms=device.createBuffer({size:camera.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  shadowView=target('depth32float',2048,2048).createView();
  base=group(common,[{buffer:uniforms},sampler,...views]);
  shade=group(light,[shadowView,device.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})]);
  const error=await device.popErrorScope();
  if(error)throw Error(error.message);
  window.b13GPU=valid=true;
  canvas.hidden=false;effects.parentElement.hidden=false;
  stats.mode='WebGPU';
  notice.textContent='';
  document.getElementById('gpu-mode').setAttribute('aria-current','true');
  document.getElementById('current-api').textContent='WebGPU';
}
window.b13Init=async xr=>{
  if(mode==='webgl')return fallback('');
  if(xr && mode!=='webgpu')return fallback('Modo compatível com o visor WebXR.');
  if(!isSecureContext)return fallback('WebGPU precisa de HTTPS ou localhost.');
  if(!navigator.gpu)return fallback('WebGPU indisponível neste navegador.');
  try{await setup()}catch(e){
    console.error('Inicialização WebGPU',e);
    fallback('WebGPU indisponível. '+e.message.slice(0,160));
  }
};
})();

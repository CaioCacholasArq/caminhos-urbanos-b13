'use strict';
const $=id=>document.getElementById(id), canvas=$('canvas');
let xrOK=false, ready=false, playing=false, immersive=false, zipped, meter=0, started=false;
window.b13Touch=matchMedia('(pointer:coarse)').matches;
const send=(...args)=>window.b13call?.(...args);
const shown=(id,on)=>$(id).hidden=!on;
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');
const showPanel=page=>{
  for(const id of ['start','paused','load','failure','result'])shown(id,id===page);
  shown('sheet',!!page);shown('bar',!page&&!immersive);
  shown('stats',!page&&!immersive&&$('performance').ariaPressed==='true');
  $('sheet').scrollTop=0;
  if(page){shown('tip',false);release();}
};
function instructions(){
  const tips=window.b13Touch?'Deslize à esquerda para andar e à direita para olhar. Gire o celular para usar a tela na horizontal.':'Use W, A, S e D ou as setas para caminhar. Arraste o mouse para olhar. Esc ou P pausa o passeio.';
  document.querySelectorAll('.how').forEach(p=>p.textContent=tips+(xrOK?' Em VR, use o analógico esquerdo para andar e o direito para girar. A pausa o passeio. B ou Y centraliza a posição.':''));
  document.querySelectorAll('.vr').forEach(b=>b.hidden=!(xrOK&&ready));
}
const problem=text=>{if(!started){$('why').textContent=text;showPanel('failure')}};
let timer;
function hint(s){clearTimeout(timer);$('tip').textContent=s;shown('tip',!immersive);timer=setTimeout(()=>shown('tip',false),5400)}
window.b13event=(type,value)=>{
  const d=JSON.parse(value);
  if(type==='ready'){ready=true;instructions();showPanel('start')}
  if(type==='play'){
    started=playing=true;immersive=d.vr;showPanel(null);$('notice').textContent='';
    if(!immersive){canvas.focus();hint(window.b13Touch?'Esquerda para andar   ·   Direita para olhar':'WASD para andar   ·   Arraste para olhar   ·   P para pausar')}
  }
  if(type==='pause'){playing=false;immersive=d.vr;if(!immersive)showPanel('paused')}
  if(type==='metrics'){
    $('timer').textContent=clock(d.time);$('meters').textContent=Math.round(d.distance)+' m';
    if(window.b13GPU)d.triangles=window.b13Stats.triangles;
    $('stats').textContent=window.b13Stats.mode+'  ·  '+d.fps+' FPS  ·  '+(d.p95?'p95 '+d.p95.toFixed(1)+' ms  ·  ':'')+(d.memory>0?(d.memory/1048576).toFixed(0)+' MiB no motor  ·  ':'')+d.triangles.toLocaleString('pt-BR')+(window.b13GPU?' triângulos na vista':' primitivas no motor')+(window.b13GPU?'  ·  '+window.b13Stats.calls+' chamadas de desenho':'')+'\nCélulas LOD 0 / 1 / 2     '+[0,1,2].map(i=>d.lod[i]||0).join(' / ');
  }
  if(type==='error'){started=false;problem(d.text)}
  if(type==='xr_error'){$('notice').textContent='Não foi possível entrar em VR. Verifique a permissão do navegador. '+d.text}
  if(type==='end'){
    playing=immersive=false;showPanel('result');shown('files',!!zipped);
    $('totals').textContent=Math.round(d.distance)+' m percorridos em '+clock(d.time)+'.';
    $('local').textContent=!d.capture?'Você explorou sem registrar o percurso. Para gerar um ZIP, autorize o registro no início de um novo passeio.':zipped?'':'Não foi possível preparar o registro nesta sessão.';
  }
};
window.b13result=(name,encoded,raw)=>{
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const blob=new Blob([bytes],{type:'application/zip'});
  $('save').href=URL.createObjectURL(blob);$('save').download=name;
  const files=Object.fromEntries(Object.entries(JSON.parse(raw)).filter(([k])=>k.endsWith('.csv')));
  
  for(const key of Object.keys(files))$('list').add(new Option(key,key));
  $('list').onchange=()=>$('preview').textContent=files[$('list').value];
  $('list').onchange();
  zipped=blob;
  if(window.File&&navigator.canShare&&navigator.share){
    const file=new File([blob],name,{type:blob.type});
    const payload={files:[file],title:'Caminhos Urbanos · B13'};
    if(navigator.canShare(payload)){
      shown('share-row',true);
      $('share').onclick=async()=>{
        $('share-status').textContent='';
        try{await navigator.share(payload)}
        catch(e){$('share-status').textContent=e.name==='AbortError'?'Compartilhamento cancelado.':'Não foi possível compartilhar pelo aplicativo. Você pode baixar o ZIP e anexá-lo à mensagem.'}
      };
    }
  }
};
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText('caiocacholas@id.uff.br');$('message').textContent='E-mail copiado.'}
  catch{$('message').textContent='Copie o endereço caiocacholas@id.uff.br'}
};
const keys=new Set(),touch=new Map();
let left=null, right=null;
function move(){
  const held=(a,b)=>+(keys.has(a)||keys.has(b)),v=touch.get(left);
  send('move',v?v.x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),v?v.y:held('KeyW','ArrowUp')-held('KeyS','ArrowDown'));
}
function release(){
  keys.clear();touch.clear();left=right=null;shown('joy',false);if(ready&&playing)send('move',0,0)
}
canvas.onpointerdown=e=>{
  if(!playing||immersive)return;
  const walk=e.pointerType!=='mouse'&&e.clientX<innerWidth/2;
  if((walk?left:right)!==null)return;
  canvas.setPointerCapture(e.pointerId);
  touch.set(e.pointerId,{cx:e.clientX,cy:e.clientY,x:0,y:0});
  if(walk){
    left=e.pointerId;shown('joy',true);
    Object.assign($('joy').style,{left:e.clientX+'px',top:e.clientY+'px'});
    $('joy').firstElementChild.style.transform='translate(0,0)';
  }else right=e.pointerId;
};
canvas.onpointermove=e=>{
  const v=touch.get(e.pointerId);
  if(!playing||!v)return;
  const dx=e.clientX-v.cx,dy=e.clientY-v.cy;
  if(e.pointerId===left){
    const size=Math.max(42,Math.hypot(dx,dy));v.x=dx/size;v.y=-dy/size;
    $('joy').firstElementChild.style.transform='translate('+v.x*36+'px,'+-v.y*36+'px)';move()
  }else if(e.pointerId===right){
    const k=e.pointerType==='mouse'?1:1.55;send('look',dx*k,dy*k);v.cx=e.clientX;v.cy=e.clientY;
  }
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  touch.delete(e.pointerId);
  if(e.pointerId===left){left=null;shown('joy',false);move()}
  if(e.pointerId===right)right=null;
};
window.addEventListener('keydown',e=>{
  if(!playing||immersive||e.ctrlKey||e.altKey||e.metaKey)return;
  if(['Escape','KeyP'].includes(e.code)&&!e.repeat){send('pause');return}
  if(/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)){
    e.preventDefault();if(!keys.has(e.code)){keys.add(e.code);move()}
  }
},true);
window.addEventListener('keyup',e=>{if(keys.delete(e.code))move()},true);
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing&&!immersive)send('pause')});
function updateChoice(){
  const capture=$('capture').checked;
  $('go').textContent=capture?'Começar com registro →':'Explorar sem registrar →';
  $('choice').textContent=capture?'Registro autorizado somente para este passeio.':'Sem autorização, o passeio começa sem registro.';
}
$('capture').onchange=updateChoice;
updateChoice();
$('go').onclick=$('continue').onclick=()=>send('play',$('capture').checked);
$('pause').onclick=()=>send('pause');
$('reset').onclick=()=>send('reset');
$('done').onclick=$('end').onclick=()=>send('end');
$('performance').onclick=()=>{let on=$('performance').getAttribute('aria-pressed')!=='true';$('performance').setAttribute('aria-pressed',on);shown('stats',on)};
$('sound').onclick=()=>{let on=$('sound').getAttribute('aria-pressed')!=='true';$('sound').setAttribute('aria-pressed',on);send('sound',on)};
shown('fs',document.fullscreenEnabled);
$('fs').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.onfullscreenchange=()=>{$('fs').textContent=document.fullscreenElement?'Sair da tela cheia':'Tela cheia'};
document.querySelectorAll('.vr').forEach(b=>b.onclick=()=>send('xr',$('capture').checked));

instructions();
const cfg={"args": [], "canvasResizePolicy": 2, "emscriptenPoolSize": 8, "ensureCrossOriginIsolationHeaders": true, "executable": "b13", "experimentalVK": false, "fileSizes": {"b13.pck": 50527836, "b13.wasm": 39514754}, "focusCanvas": false, "gdextensionLibs": [], "godotPoolSize": 4};
cfg.persistentPaths=[];
async function boot(){
  if(!window.Engine)throw Error('O navegador não carregou o motor. Confira a conexão e tente novamente.');
  const missing=Engine.getMissingFeatures({threads:false});
  if(missing.length)throw Error('O navegador precisa de '+missing.join(', ')+'.');
  $('detail').textContent='Verificando a compatibilidade com WebGPU…';
  if(navigator.xr)try{xrOK=await navigator.xr.isSessionSupported('immersive-vr')}catch{}
  await window.b13Init(xrOK);
  if(window.b13GPU)xrOK=false;
  instructions();
  const engine=new Engine(cfg);
  await engine.startGame({canvas, onProgress:(n,total)=>{
    if(ready||!total)return;
    meter=Math.max(meter,Math.min(100,100*n/total));$('progress').value=meter;
    $('detail').textContent=meter>99?'Preparando árvores, calçadas e edifícios…':Math.round(meter)+'%  ·  '+Math.ceil(total/1e6)+' MB antes da compressão';
  },onPrintError:msg=>{console.error(msg);if(/SCRIPT ERROR|Failed to load script|Failed to load resource|out of memory/i.test(msg))problem('Erro no carregamento. '+msg.slice(0,170))},
  onExit:()=>{if(!ready)problem('O visualizador encerrou durante a preparação.')}});
}
canvas.addEventListener('webglcontextlost',()=>{started=false;problem('O navegador perdeu o contexto gráfico. Feche outras abas e tente novamente.')});
boot().catch(e=>problem(String(e.message||e)));

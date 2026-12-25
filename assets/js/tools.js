/* Retrace · tools — social media helpers: crop & resize, compress, caption counter, carousel/grid splitter, watermark, palette, contrast */
import { $, $$, clamp, toast, cv, ctx, esc, store, fmtB, frame } from './util.js?v=10';

/* ---------- shared ---------- */
const base=n=>(n||'image').replace(/\.[^.]+$/,'').replace(/[^\w\u0600-\u06FF-]+/g,'-').slice(0,40)||'image';
const ext=t=>t==='image/png'?'png':t==='image/webp'?'webp':'jpg';
const toBlob=(c,type,q)=>new Promise(r=>c.toBlob(r,type,q));
let DL=null;self.claude?.use?.('downloads').then(d=>DL=d).catch(()=>{});
async function download(name,blob){
  if(DL){try{await DL.save({filename:name,data:blob});return true}catch(e){if(e?.code!=='declined')toast("Couldn't save: "+(e?.message||e?.code));return false}}
  const url=URL.createObjectURL(blob),a=Object.assign(document.createElement('a'),{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);return true}
async function downloadMany(list){let n=0;for(const[name,blob]of list){if(await download(name,blob))n++;await new Promise(r=>setTimeout(r,350))}toast(`Downloaded ${n} file${n===1?'':'s'}`)}
async function readImg(file){const img=await createImageBitmap(file,{imageOrientation:'from-image'});return{img,name:file.name||'pasted.png',size:file.size,type:file.type,w:img.width,h:img.height,url:URL.createObjectURL(file)}}
function bindDrop(zone,input,fn){input.addEventListener('change',e=>{const f=[...e.target.files];if(f.length)fn(f);e.target.value=''});
  const el=zone.closest('.card')||zone;el.addEventListener('dragover',e=>{e.preventDefault();el.classList.add('drag')});el.addEventListener('dragleave',e=>{if(!el.contains(e.relatedTarget))el.classList.remove('drag')});
  el.addEventListener('drop',e=>{e.preventDefault();el.classList.remove('drag');const f=[...e.dataTransfer.files].filter(x=>x.type.startsWith('image/'));if(f.length)fn(f)})}
async function loadAll(files){const out=[];for(const f of files){try{out.push(await readImg(f))}catch(e){toast(`Couldn't read ${f.name}`)}}return out}

/* ---------- view + tool routing (#workspace…, #detect, #tools-…) ---------- */
const TOOLS=['crop','compress','caption','split','mark','palette','contrast'];
let curTool=store.get('retrace.tool','crop');
function route(){const h=location.hash.slice(1),tools=h.startsWith('tools'),view=tools?'tools':h==='detect'?'detect':'check',was=document.body.dataset.view;document.body.dataset.view=view;if(view==='detect'&&was!==view)scrollTo({top:0,behavior:'instant'});
  $$('.views a').forEach(a=>a.classList.toggle('on',a.dataset.v===view));
  if(tools){const t=h.split('-')[1];if(TOOLS.includes(t))curTool=t;store.set('retrace.tool',curTool);
    $$('.tpick a').forEach(a=>a.classList.toggle('on',a.dataset.t===curTool));$('.tpick a.on')?.scrollIntoView({block:'nearest',inline:'center'});$$('.tpanel').forEach(p=>p.classList.toggle('on',p.id==='t-'+curTool));
    if(h==='tools')scrollTo({top:0});if(curTool==='crop')requestAnimationFrame(drawCrop)}}
addEventListener('hashchange',route);route();
// paste images into the active tool
addEventListener('paste',e=>{if(document.body.dataset.view!=='tools')return;const fs=[...(e.clipboardData?.items||[])].filter(i=>i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);if(!fs.length)return;
  e.stopImmediatePropagation();({crop:addCrop,compress:addZ,split:fs2=>setSplit(fs2[0]),mark:addW,palette:fs2=>setPal(fs2[0])})[curTool]?.(fs)},true);

/* ================= CROP & RESIZE ================= */
const RATIOS=[['9:16',9/16],['4:5',4/5],['3:4',3/4],['1:1',1],['16:9',16/9],['4:3',4/3],['2:3',2/3],['3:2',3/2],['1.91:1',1.91],['Free',0],['Custom',-1]];
const PLAT=[['Choose a platform…',0,0],['Instagram post · portrait 1080×1350',1080,1350],['Instagram post · square 1080×1080',1080,1080],['Instagram post · landscape 1080×566',1080,566],['Instagram story / reel 1080×1920',1080,1920],['Instagram profile picture 320×320',320,320],
  ['TikTok video / photo 1080×1920',1080,1920],['Facebook post 1200×630',1200,630],['Facebook story 1080×1920',1080,1920],['Facebook cover 1640×624',1640,624],['X (Twitter) post 1600×900',1600,900],['X header 1500×500',1500,500],
  ['LinkedIn post 1200×627',1200,627],['LinkedIn banner 1584×396',1584,396],['YouTube thumbnail 1280×720',1280,720],['YouTube banner 2560×1440',2560,1440],['Pinterest pin 1000×1500',1000,1500],['Snapchat 1080×1920',1080,1920],['WhatsApp status 1080×1920',1080,1920],['Threads post 1080×1350',1080,1350]];
const C={list:[],cur:-1,ratio:4/5,rlabel:'4:5',plat:0,ov:'none',k:1,drag:null};
$('#cRatios').innerHTML=RATIOS.map(r=>`<button data-r="${r[0]}" class="${r[0]==='4:5'?'on':''}">${r[0]}</button>`).join('');
$('#cPlat').innerHTML=PLAT.map((p,i)=>`<option value="${i}">${esc(p[0])}</option>`).join('');
function cItem(){return C.list[C.cur]}
function curRatio(){if(C.ratio===-1){const w=+$('#cRW').value||1,h=+$('#cRH').value||1;return w/h}return C.ratio}
function srcDims(it){return it.rot%180?[it.h,it.w]:[it.w,it.h]}
function rotated(it){const[W,H]=srcDims(it),c=cv(W,H),x=ctx(c);x.translate(W/2,H/2);x.rotate(it.rot*Math.PI/180);if(it.flip)x.scale(-1,1);x.drawImage(it.img,-it.w/2,-it.h/2);return c}
function fitCrop(it,fill=true){const[W,H]=srcDims(it),r=curRatio();if(!r){it.cr={x:0,y:0,w:W,h:H};return}
  let w=W,h=w/r;if(h>H){h=H;w=h*r}if(!fill){w*=.8;h*=.8}it.cr={x:(W-w)/2,y:(H-h)/2,w,h}}
async function addCrop(files){const its=await loadAll(files);for(const it of its){it.rot=0;it.flip=false;it.rc=null;fitCrop(it);C.list.push(it)}if(its.length){C.cur=C.list.length-its.length;showCrop();commit(true)}}
bindDrop($('#cDrop'),$('#cFile'),addCrop);
function showCrop(){const has=C.list.length>0;$('#cDrop').classList.toggle('hide',has);$('#cCv').classList.toggle('hide',!has);
  $('#cStrip').innerHTML=C.list.map((it,i)=>`<button data-i="${i}" class="${i===C.cur?'on':''}" aria-label="Crop ${esc(it.name)}"><img src="${it.url}" alt=""></button>`).join('')+(has?'<button id="cAdd" aria-label="Add more photos" style="font-size:26px;color:var(--mute)">+</button>':'');drawCrop()}
$('#cStrip').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='cAdd')return $('#cFile').click();C.cur=+b.dataset.i;showCrop()});
function outSize(it){const cr=it.cr,mode=$('#cSize').value,p=PLAT[C.plat];
  if(mode==='plat'&&p[1])return[p[1],p[2]];if(mode==='w1080')return[1080,Math.round(1080*cr.h/cr.w)];if(mode==='w2048')return[2048,Math.round(2048*cr.h/cr.w)];
  if(mode==='custom'){const w=clamp(+$('#cW').value||1600,16,8000);return[w,Math.round(w*cr.h/cr.w)]}return[Math.round(cr.w),Math.round(cr.h)]}
function drawCrop(){const it=cItem(),c=$('#cCv');if(!it||c.classList.contains('hide'))return;if(!it.rc)it.rc=rotated(it);const[W,H]=srcDims(it);
  const box=$('#cStage').getBoundingClientRect(),maxW=Math.max(280,box.width-2),maxH=Math.max(280,Math.min(innerHeight*.7,900));const k=Math.min(maxW/W,maxH/H);C.k=k;
  c.width=Math.round(W*k);c.height=Math.round(H*k);const x=ctx(c),r=it.cr;x.drawImage(it.rc,0,0,c.width,c.height);
  x.fillStyle='rgba(0,0,0,.6)';x.beginPath();x.rect(0,0,c.width,c.height);x.rect(r.x*k,r.y*k,r.w*k,r.h*k);x.fill('evenodd');
  const X=r.x*k,Y=r.y*k,w=r.w*k,h=r.h*k;x.strokeStyle='#fff';x.lineWidth=2;x.strokeRect(X+1,Y+1,w-2,h-2);
  overlay(x,X,Y,w,h);
  x.fillStyle='#fff';for(const[hx,hy]of[[X,Y],[X+w,Y],[X,Y+h],[X+w,Y+h]]){x.fillRect(hx-7,hy-7,14,14)}x.fillStyle='#ff5b3a';for(const[hx,hy]of[[X,Y],[X+w,Y],[X,Y+h],[X+w,Y+h]])x.fillRect(hx-4,hy-4,8,8);
  const[ow,oh]=outSize(it);$('#cInfo').textContent=`Crop ${Math.round(r.w)}×${Math.round(r.h)} px from ${W}×${H} → saves ${ow}×${oh} px${ow>r.w*1.05?' (upscaled: the photo is smaller than this size)':''}`}
function overlay(x,X,Y,w,h){const o=C.ov;x.save();x.lineWidth=1.5;
  if(o==='thirds'){x.strokeStyle='rgba(255,255,255,.75)';x.beginPath();for(const f of[1/3,2/3]){x.moveTo(X+w*f,Y);x.lineTo(X+w*f,Y+h);x.moveTo(X,Y+h*f);x.lineTo(X+w,Y+h*f)}x.stroke()}
  if(o==='reels'||o==='tiktok'){const z=o==='reels'?{t:.13,b:.22,r:.12,l:.04}:{t:.1,b:.26,r:.15,l:.04};x.fillStyle='rgba(255,91,58,.33)';
    x.fillRect(X,Y,w,h*z.t);x.fillRect(X,Y+h*(1-z.b),w,h*z.b);x.fillRect(X+w*(1-z.r),Y+h*z.t,w*z.r,h*(1-z.t-z.b));x.fillRect(X,Y+h*z.t,w*z.l,h*(1-z.t-z.b));
    x.strokeStyle='#fff';x.setLineDash([6,5]);x.strokeRect(X+w*z.l,Y+h*z.t,w*(1-z.l-z.r),h*(1-z.t-z.b));x.setLineDash([]);x.fillStyle='#fff';x.font='600 12px Inter,sans-serif';x.fillText('Keep text and faces inside the dashed box',X+w*z.l+6,Y+h*z.t+16)}
  if(o==='grid34'){const gh=w*4/3>h?h:w*4/3,gw=gh*3/4,gx=X+(w-gw)/2,gy=Y+(h-gh)/2;x.fillStyle='rgba(0,0,0,.45)';x.beginPath();x.rect(X,Y,w,h);x.rect(gx,gy,gw,gh);x.fill('evenodd');x.strokeStyle='#35d0b4';x.setLineDash([6,5]);x.strokeRect(gx,gy,gw,gh);x.setLineDash([]);x.fillStyle='#fff';x.font='600 12px Inter,sans-serif';x.fillText('Shown in the profile grid',gx+6,gy+16)}
  if(o==='circle'){const R=Math.min(w,h)/2;x.fillStyle='rgba(0,0,0,.45)';x.beginPath();x.rect(X,Y,w,h);x.arc(X+w/2,Y+h/2,R,0,7);x.fill('evenodd');x.strokeStyle='#35d0b4';x.beginPath();x.arc(X+w/2,Y+h/2,R,0,7);x.stroke()}
  x.restore()}
{const c=$('#cCv');const pt=e=>{const b=c.getBoundingClientRect();return[(e.clientX-b.left)/b.width*c.width/C.k,(e.clientY-b.top)/b.height*c.height/C.k]};
  c.addEventListener('pointerdown',e=>{const it=cItem();if(!it)return;const[x,y]=pt(e),r=it.cr,hs=16/C.k;c.setPointerCapture(e.pointerId);let corner=null;
    for(const[cx,cy,n]of[[r.x,r.y,'tl'],[r.x+r.w,r.y,'tr'],[r.x,r.y+r.h,'bl'],[r.x+r.w,r.y+r.h,'br']])if(Math.abs(x-cx)<hs&&Math.abs(y-cy)<hs)corner=n;
    C.drag={corner,x,y,r:{...r}}});
  c.addEventListener('pointermove',e=>{const d=C.drag,it=cItem();if(!d||!it)return;const[x,y]=pt(e),[W,H]=srcDims(it),rt=curRatio();let r={...d.r};
    if(!d.corner){r.x=clamp(d.r.x+x-d.x,0,W-r.w);r.y=clamp(d.r.y+y-d.y,0,H-r.h)}
    else{const ax=d.corner.includes('l')?d.r.x+d.r.w:d.r.x,ay=d.corner.includes('t')?d.r.y+d.r.h:d.r.y;let w=Math.abs(clamp(x,0,W)-ax),h=Math.abs(clamp(y,0,H)-ay);
      if(rt){if(w/h>rt)w=h*rt;else h=w/rt}w=Math.max(20,w);h=Math.max(20,rt?w/rt:h);
      const mw=d.corner.includes('l')?ax:W-ax,mh=d.corner.includes('t')?ay:H-ay;if(w>mw){w=mw;if(rt)h=w/rt}if(h>mh){h=mh;if(rt)w=h*rt}
      r={w,h,x:d.corner.includes('l')?ax-w:ax,y:d.corner.includes('t')?ay-h:ay}}
    it.cr=r;drawCrop()});
  c.addEventListener('pointerup',()=>{if(C.drag){C.drag=null;commit()}});c.addEventListener('pointercancel',()=>{C.drag=null;commit()});
  c.addEventListener('keydown',e=>{const it=cItem();if(!it)return;const[W,H]=srcDims(it),s=e.shiftKey?20:2,r=it.cr;let h=true;
    if(e.key==='ArrowLeft')r.x=clamp(r.x-s,0,W-r.w);else if(e.key==='ArrowRight')r.x=clamp(r.x+s,0,W-r.w);else if(e.key==='ArrowUp')r.y=clamp(r.y-s,0,H-r.h);else if(e.key==='ArrowDown')r.y=clamp(r.y+s,0,H-r.h);else h=false;if(h){e.preventDefault();drawCrop()}});c.addEventListener('keyup',e=>{if(e.key.startsWith('Arrow'))commit()})}
$('#cRatios').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const r=RATIOS.find(x=>x[0]===b.dataset.r);C.ratio=r[1];C.rlabel=r[0];
  $$('#cRatios button').forEach(x=>x.classList.toggle('on',x===b));$('#cCustom').classList.toggle('hide',r[1]!==-1);C.plat=0;$('#cPlat').value=0;if($('#cSize').value==='plat')$('#cSize').value='orig';C.list.forEach(it=>fitCrop(it));drawCrop();commit()});
['#cRW','#cRH'].forEach(s=>$(s).addEventListener('input',()=>{C.rlabel=`${$('#cRW').value}:${$('#cRH').value}`;C.list.forEach(it=>fitCrop(it));drawCrop()}));['#cRW','#cRH'].forEach(s=>$(s).addEventListener('change',()=>commit()));
$('#cPlat').addEventListener('change',e=>{C.plat=+e.target.value;const p=PLAT[C.plat];if(!p[1])return;C.ratio=p[1]/p[2];C.rlabel=`${p[1]}x${p[2]}`;
  $$('#cRatios button').forEach(x=>x.classList.toggle('on',Math.abs((RATIOS.find(r=>r[0]===x.dataset.r)[1])-C.ratio)<.01));$('#cCustom').classList.add('hide');$('#cSize').value='plat';
  C.list.forEach(it=>fitCrop(it));if(p[1]===1080&&p[2]===1920&&C.ov==='none')setOv('reels');drawCrop();commit()});
$('#cSize').addEventListener('change',e=>{$('#cW').classList.toggle('hide',e.target.value!=='custom');if(e.target.value==='plat'&&!C.plat)toast('Pick a platform first');drawCrop()});
$('#cW').addEventListener('input',drawCrop);
function setOv(o){C.ov=o;$$('#cOv button').forEach(b=>b.classList.toggle('on',b.dataset.o===o));drawCrop()}
$('#cOv').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setOv(b.dataset.o)});
$('#cRot').addEventListener('click',()=>{const it=cItem();if(!it)return;it.rot=(it.rot+90)%360;it.rc=null;fitCrop(it);drawCrop();commit()});
$('#cFlip').addEventListener('click',()=>{const it=cItem();if(!it)return;it.flip=!it.flip;it.rc=null;drawCrop();commit()});
$('#cFit').addEventListener('click',()=>{const it=cItem();if(it){fitCrop(it,true);drawCrop();commit()}});
$('#cCenter').addEventListener('click',()=>{const it=cItem();if(!it)return;const[W,H]=srcDims(it);it.cr.x=(W-it.cr.w)/2;it.cr.y=(H-it.cr.h)/2;drawCrop();commit()});

/* undo / redo / reset: every crop move, ratio change, rotation and flip is a step */
const HIS={stack:[],i:-1,max:200};
function snap(){return JSON.stringify({ratio:C.ratio,rlabel:C.rlabel,plat:C.plat,rw:$('#cRW').value,rh:$('#cRH').value,size:$('#cSize').value,cur:C.cur,
  items:C.list.map(it=>({rot:it.rot,flip:it.flip,cr:{x:+it.cr.x.toFixed(2),y:+it.cr.y.toFixed(2),w:+it.cr.w.toFixed(2),h:+it.cr.h.toFixed(2)}}))})}
function commit(fresh){const s2=snap();if(!fresh&&HIS.stack[HIS.i]===s2)return;HIS.stack.length=HIS.i+1;HIS.stack.push(s2);if(HIS.stack.length>HIS.max)HIS.stack.shift();HIS.i=HIS.stack.length-1;undoUi()}
function restore(str){const o=JSON.parse(str);C.ratio=o.ratio;C.rlabel=o.rlabel;C.plat=o.plat;$('#cRW').value=o.rw;$('#cRH').value=o.rh;$('#cSize').value=o.size;$('#cPlat').value=o.plat;$('#cW').classList.toggle('hide',o.size!=='custom');
  o.items.forEach((s3,k)=>{const it=C.list[k];if(!it)return;if(it.rot!==s3.rot||it.flip!==s3.flip)it.rc=null;it.rot=s3.rot;it.flip=s3.flip;it.cr={...s3.cr}});
  const lab=RATIOS.find(r=>r[1]===C.ratio)?.[0];$$('#cRatios button').forEach(x=>x.classList.toggle('on',lab?x.dataset.r===lab:Math.abs(RATIOS.find(r=>r[0]===x.dataset.r)[1]-C.ratio)<.01));
  $('#cCustom').classList.toggle('hide',C.ratio!==-1);if(o.cur<C.list.length&&o.cur!==C.cur){C.cur=o.cur;showCrop()}else drawCrop();undoUi()}
function undo(){if(HIS.i<=0)return;HIS.i--;restore(HIS.stack[HIS.i])}
function redo(){if(HIS.i>=HIS.stack.length-1)return;HIS.i++;restore(HIS.stack[HIS.i])}
function undoUi(){$('#cUndo').disabled=HIS.i<=0;$('#cRedo').disabled=HIS.i>=HIS.stack.length-1;$('#cReset').disabled=!cItem()}
$('#cUndo').addEventListener('click',undo);$('#cRedo').addEventListener('click',redo);
$('#cReset').addEventListener('click',()=>{const it=cItem();if(!it)return;it.rot=0;it.flip=false;it.rc=null;C.ratio=0;C.rlabel='Free';C.plat=0;$('#cPlat').value=0;if($('#cSize').value==='plat')$('#cSize').value='orig';
  $$('#cRatios button').forEach(x=>x.classList.toggle('on',x.dataset.r==='Free'));$('#cCustom').classList.add('hide');it.cr={x:0,y:0,w:it.w,h:it.h};drawCrop();commit();toast('Back to the original photo. Undo brings your crop back.')});
addEventListener('keydown',e=>{if(document.body.dataset.view!=='tools'||curTool!=='crop'||!(e.ctrlKey||e.metaKey)||e.target.closest('input,textarea,select'))return;const k=e.key.toLowerCase();
  if(k==='z'&&!e.shiftKey){e.preventDefault();undo()}else if((k==='z'&&e.shiftKey)||k==='y'){e.preventDefault();redo()}});
undoUi();
addEventListener('resize',()=>{if(curTool==='crop')drawCrop()});
async function renderCrop(it){if(!it.rc)it.rc=rotated(it);const[ow,oh]=outSize(it),c=cv(ow,oh),x=ctx(c),fmt=$('#cFmt').value;x.imageSmoothingQuality='high';
  if(fmt==='image/jpeg'){x.fillStyle='#fff';x.fillRect(0,0,ow,oh)}x.drawImage(it.rc,it.cr.x,it.cr.y,it.cr.w,it.cr.h,0,0,ow,oh);
  return[`${base(it.name)}-${C.rlabel.replace(/[:.]/g,'x')}.${ext(fmt)}`,await toBlob(c,fmt,$('#cQ').value/100)]}
$('#cGo').addEventListener('click',async()=>{const it=cItem();if(!it)return toast('Add a photo first');const[n,b]=await renderCrop(it);if(await download(n,b))toast(`Downloaded ${n} · ${fmtB(b.size)}`)});
$('#cAll').addEventListener('click',async()=>{if(!C.list.length)return toast('Add photos first');const out=[];for(const it of C.list)out.push(await renderCrop(it));downloadMany(out)});

/* ================= COMPRESS & CONVERT ================= */
const Z={list:[]};
async function addZ(files){Z.list.push(...(await loadAll(files)).map(i=>({...i,out:null})));renderZ();$('#zGo').click()}
bindDrop($('#zFile').closest('.drop'),$('#zFile'),addZ);
$('#zQ').addEventListener('input',e=>$('#zQv').textContent=e.target.value);
$('#zMode').addEventListener('change',e=>{$('#zQf').classList.toggle('hide',e.target.value!=='q');$('#zKf').classList.toggle('hide',e.target.value==='q')});
function renderZ(){let a=0,b=0;$('#zList').innerHTML=Z.list.map((it,i)=>{a+=it.size;if(it.out)b+=it.out.size;const s=it.out?1-it.out.size/it.size:0;
  return`<div class="zrow"><img src="${it.url}" alt=""><div style="min-width:0"><b>${esc(it.name)}</b><span class="small muted">${it.w}×${it.h} · ${fmtB(it.size)}${it.out?` → ${it.out.w}×${it.out.h} · ${fmtB(it.out.size)}`:''}</span></div><span class="save ${s<0?'neg':''}">${it.out?(s>=0?'−':'+')+Math.abs(Math.round(s*100))+'%':'…'}</span><button class="btn sm" data-i="${i}" ${it.out?'':'disabled'}>Download</button></div>`}).join('');
  $('#zSum').textContent=Z.list.length?`${Z.list.length} image${Z.list.length>1?'s':''} · ${fmtB(a)}${b?` → ${fmtB(b)} (saved ${Math.max(0,Math.round((1-b/a)*100))}%)`:''}`:''}
$('#zList').addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(!b)return;const it=Z.list[+b.dataset.i];download(it.out.name,it.out.blob)});
async function compressOne(it){const fmt=$('#zFmt').value==='keep'?(/png|webp/.test(it.type)?it.type:'image/jpeg'):$('#zFmt').value,mx=+$('#zMax').value,k=mx?Math.min(1,mx/Math.max(it.w,it.h)):1;
  const w=Math.round(it.w*k),h=Math.round(it.h*k),c=cv(w,h),x=ctx(c);x.imageSmoothingQuality='high';if(fmt==='image/jpeg'){x.fillStyle='#fff';x.fillRect(0,0,w,h)}x.drawImage(it.img,0,0,w,h);
  let blob;if($('#zMode').value==='kb'&&fmt!=='image/png'){const target=(+$('#zKb').value||500)*1024;let lo=.2,hi=.98;blob=await toBlob(c,fmt,hi);if(blob.size>target){for(let i=0;i<8;i++){const m=(lo+hi)/2,b=await toBlob(c,fmt,m);if(b.size>target)hi=m;else{lo=m;blob=b}}if(blob.size>target)blob=await toBlob(c,fmt,lo)}}
  else blob=await toBlob(c,fmt,$('#zQ').value/100);
  return{blob,size:blob.size,w,h,name:`${base(it.name)}.${ext(fmt)}`}}
$('#zGo').addEventListener('click',async()=>{if(!Z.list.length)return toast('Add images first');const b=$('#zGo');b.disabled=true;for(const it of Z.list){it.out=await compressOne(it);renderZ();await frame()}b.disabled=false;
  if($('#zMode').value==='kb'&&Z.list.some(i=>i.out.size>(+$('#zKb').value||500)*1024))toast('Some images are still over the limit: choose a smaller longest side');});
$('#zAll').addEventListener('click',()=>{const r=Z.list.filter(i=>i.out);if(!r.length)return toast('Compress first');downloadMany(r.map(i=>[i.out.name,i.out.blob]))});

/* ================= CAPTION COUNTER ================= */
const LIMS=[['Instagram caption',2200,30],['TikTok caption',4000],['X (Twitter) post',280,0,'x'],['Threads post',500],['Facebook post',63206],['LinkedIn post',3000],['YouTube title',100],['YouTube description',5000],['Pinterest description',500]];
const seg='Segmenter'in Intl?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const glen=s=>seg?[...seg.segment(s)].length:[...s].length;
const RX={tag:/(^|\s)#[\p{L}\p{N}_]+/gu,men:/(^|\s)@[\w.]+/gu,url:/https?:\/\/\S+/g,emo:/\p{Extended_Pictographic}/gu};
function xlen(s){const urls=s.match(RX.url)||[];let t=s.replace(RX.url,'');let n=urls.length*23;for(const ch of seg?[...seg.segment(t)].map(x=>x.segment):[...t]){const cp=ch.codePointAt(0);n+=(cp<=0x10FF||(cp>=0x2000&&cp<=0x200D)||(cp>=0x2010&&cp<=0x201F)||(cp>=0x2032&&cp<=0x2037))?1:2}return n}
function caption(){const s=$('#kTxt').value;store.set('retrace.caption',s);const tags=(s.match(RX.tag)||[]).map(t=>t.trim()),uniq=new Set(tags.map(t=>t.toLowerCase()));
  const st=[['Characters',glen(s)],['Words',(s.trim().match(/\S+/g)||[]).length],['Hashtags',tags.length],['Mentions',(s.match(RX.men)||[]).length],['Emojis',(s.match(RX.emo)||[]).length],['Lines',s?s.split('\n').length:0]];
  $('#kStats').innerHTML=st.map(([l,v])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')+(tags.length!==uniq.size?`<div><b style="color:var(--acc)">${tags.length-uniq.size}</b><span>Duplicate hashtags</span></div>`:'');
  const L=glen(s);$('#kLim').innerHTML=LIMS.map(([n,max,tagMax,kind])=>{const v=kind==='x'?xlen(s):L,over=v>max||(tagMax&&tags.length>tagMax),p=Math.min(100,v/max*100);
    return`<div class="lim ${over?'over':''}"><div class="top"><span>${n}</span><b>${v.toLocaleString()} / ${max.toLocaleString()}${tagMax?` · #${tags.length}/${tagMax}`:''}</b></div><div class="track"><i style="width:${p}%;background:${over?'var(--acc)':p>85?'var(--mid)':'var(--ok)'}"></i></div></div>`}).join('');
  const chars=seg?[...seg.segment(s)].map(x=>x.segment):[...s],cut=chars.slice(0,125).join(''),first=cut.split('\n').slice(0,2).join('\n');
  $('#kPrev').innerHTML=esc(first.length<s.length?first.replace(/\s+\S*$/,''):s)+(first.length<s.length?'<span class="more"> … more</span>':'')}
$('#kTxt').value=store.get('retrace.caption','');$('#kTxt').addEventListener('input',caption);caption();
const setK=v=>{$('#kTxt').value=v;caption()};
const copy=async(t,m)=>{try{await navigator.clipboard.writeText(t);toast(m)}catch(e){toast('Copy was blocked by the browser')}};
$('#kFix').addEventListener('click',()=>{setK($('#kTxt').value.replace(/\n[ \t]*(?=\n)/g,'\n\u2800'));toast('Empty lines now survive on Instagram')});
$('#kDup').addEventListener('click',()=>{const seen=new Set();setK($('#kTxt').value.replace(RX.tag,(m,sp)=>{const k=m.trim().toLowerCase();if(seen.has(k))return'';seen.add(k);return m}).replace(/[ \t]{2,}/g,' '));toast('Duplicates removed')});
$('#kEnd').addEventListener('click',()=>{const s=$('#kTxt').value,tags=(s.match(RX.tag)||[]).map(t=>t.trim());setK(s.replace(RX.tag,'$1').replace(/[ \t]{2,}/g,' ').trimEnd()+'\n\u2800\n'+tags.join(' '))});
$('#kTags').addEventListener('click',()=>copy([...new Set(($('#kTxt').value.match(RX.tag)||[]).map(t=>t.trim()))].join(' '),'Hashtags copied'));
$('#kCopy').addEventListener('click',()=>copy($('#kTxt').value,'Caption copied'));
$('#kClr').addEventListener('click',()=>setK(''));
// fancy text (Latin letters and digits only; Arabic has no such characters)
const FANCY=[['Bold',0x1D400,0x1D41A,0x1D7CE],['Italic',0x1D434,0x1D44E,null],['Bold italic',0x1D468,0x1D482,null],['Sans bold',0x1D5D4,0x1D5EE,0x1D7EC],['Script',0x1D4D0,0x1D4EA,null],['Monospace',0x1D670,0x1D68A,0x1D7F6],['Double-struck',0x1D538,0x1D552,0x1D7D8]];
const HOLES={0x1D455:0x210E,0x1D53A:0x2102,0x1D53F:0x210D,0x1D545:0x2115,0x1D547:0x2119,0x1D548:0x211A,0x1D549:0x211D,0x1D551:0x2124};
function fancy(s,[,U,Lw,D]){return[...s].map(ch=>{const c=ch.codePointAt(0);let o=null;if(c>=65&&c<=90)o=U+c-65;else if(c>=97&&c<=122)o=Lw+c-97;else if(D&&c>=48&&c<=57)o=D+c-48;if(o==null)return ch;return String.fromCodePoint(HOLES[o]||o)}).join('')}
function renderF(){const s=$('#fIn').value||'Weekend Sale 2025';$('#fOut').innerHTML=FANCY.map((f,i)=>`<button data-i="${i}" title="Copy ${f[0]}"><span class="small muted">${f[0]}</span><br>${esc(fancy(s,f))}</button>`).join('')}
$('#fIn').addEventListener('input',renderF);renderF();
$('#fOut').addEventListener('click',e=>{const b=e.target.closest('button');if(b)copy(fancy($('#fIn').value||'Weekend Sale 2025',FANCY[+b.dataset.i]),'Styled text copied')});

/* ================= CAROUSEL & GRID SPLITTER ================= */
const SP={it:null,mode:'carousel',ox:.5,oy:.5,drag:null};
async function setSplit(f){const[it]=await loadAll([f]);if(!it)return;SP.it=it;SP.ox=SP.oy=.5;$('#sDrop').classList.add('hide');$('#sCv').classList.remove('hide');drawSplit()}
bindDrop($('#sDrop'),$('#sFile'),fs=>setSplit(fs[0]));
function splitGeo(){const it=SP.it,cols=+$('#sN').value,rows=SP.mode==='grid'?+$('#sRows').value:1,tr=+$('#sRatio').value,R=cols*tr/rows;
  let w=it.w,h=w/R;if(h>it.h){h=it.h;w=h*R}return{cols,rows,x:(it.w-w)*SP.ox,y:(it.h-h)*SP.oy,w,h}}
function drawSplit(){const it=SP.it;if(!it)return;const c=$('#sCv'),k=Math.min(1,1000/it.w,(innerHeight*.65)/it.h);c.width=Math.round(it.w*k);c.height=Math.round(it.h*k);const x=ctx(c),g=splitGeo();
  x.drawImage(it.img,0,0,c.width,c.height);x.fillStyle='rgba(0,0,0,.6)';x.beginPath();x.rect(0,0,c.width,c.height);x.rect(g.x*k,g.y*k,g.w*k,g.h*k);x.fill('evenodd');
  x.strokeStyle='#fff';x.lineWidth=2;x.strokeRect(g.x*k,g.y*k,g.w*k,g.h*k);x.setLineDash([6,5]);x.beginPath();
  for(let i=1;i<g.cols;i++){x.moveTo((g.x+g.w*i/g.cols)*k,g.y*k);x.lineTo((g.x+g.w*i/g.cols)*k,(g.y+g.h)*k)}for(let j=1;j<g.rows;j++){x.moveTo(g.x*k,(g.y+g.h*j/g.rows)*k);x.lineTo((g.x+g.w)*k,(g.y+g.h*j/g.rows)*k)}x.stroke();x.setLineDash([]);
  x.font='800 18px Syne,sans-serif';x.fillStyle='#fff';const n=g.cols*g.rows;for(let j=0;j<g.rows;j++)for(let i=0;i<g.cols;i++){const idx=SP.mode==='grid'?n-(j*g.cols+i):j*g.cols+i+1;x.fillText(idx,(g.x+g.w*i/g.cols)*k+10,(g.y+g.h*j/g.rows)*k+26)}
  $('#sInfo').textContent=SP.mode==='grid'?`Numbers show the posting order: post 1 first, ${n} last, so the grid lines up on your profile.`:`Swipe order 1 to ${n}. Drag on the image to move the framing.`}
$('#sMode').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;SP.mode=b.dataset.m;$('#sRowsF').classList.toggle('hide',SP.mode!=='grid');$$('#sMode button').forEach(x=>x.classList.toggle('on',x===b));if(SP.mode==='grid'&&$('#sN').value>'3')$('#sN').value='3';drawSplit()});
['#sN','#sRows','#sRatio'].forEach(s=>$(s).addEventListener('change',drawSplit));
{const c=$('#sCv');c.addEventListener('pointerdown',e=>{if(!SP.it)return;c.setPointerCapture(e.pointerId);SP.drag={x:e.clientX,y:e.clientY,ox:SP.ox,oy:SP.oy}});
  c.addEventListener('pointermove',e=>{const d=SP.drag;if(!d)return;const g=splitGeo(),b=c.getBoundingClientRect(),sc=SP.it.w/b.width,fx=SP.it.w-g.w,fy=SP.it.h-g.h;
    SP.ox=fx>0?clamp(d.ox+(e.clientX-d.x)*sc/fx):.5;SP.oy=fy>0?clamp(d.oy+(e.clientY-d.y)*sc/fy):.5;drawSplit()});c.addEventListener('pointerup',()=>SP.drag=null)}
$('#sGo').addEventListener('click',async()=>{if(!SP.it)return toast('Add an image first');const g=splitGeo(),tw=1080,th=Math.round(1080/+$('#sRatio').value),out=[],n=g.cols*g.rows;
  for(let j=0;j<g.rows;j++)for(let i=0;i<g.cols;i++){const c=cv(tw,th),x=ctx(c);x.imageSmoothingQuality='high';x.drawImage(SP.it.img,g.x+g.w*i/g.cols,g.y+g.h*j/g.rows,g.w/g.cols,g.h/g.rows,0,0,tw,th);
    const idx=SP.mode==='grid'?n-(j*g.cols+i):j*g.cols+i+1;out.push([`${base(SP.it.name)}-${String(idx).padStart(2,'0')}.jpg`,await toBlob(c,'image/jpeg',.93)])}
  out.sort((a,b)=>a[0]<b[0]?-1:1);downloadMany(out)});

/* ================= WATERMARK ================= */
const WM={list:[],cur:0,logo:null};
async function addW(files){WM.list.push(...await loadAll(files));$('#wDrop').classList.add('hide');$('#wCv').classList.remove('hide');drawW()}
bindDrop($('#wDrop'),$('#wFile'),addW);
$('#wLogo').addEventListener('change',async e=>{const f=e.target.files[0];if(f){WM.logo=(await loadAll([f]))[0];toast('Logo will be used instead of text');drawW()}});
function stamp(x,W,H){const sz=+$('#wSz').value/100,op=+$('#wOp').value/100,pos=$('#wPos').value,m=Math.round(Math.min(W,H)*.035),col=$('#wCol').value;x.save();x.globalAlpha=op;
  if($('#wSh').checked){x.shadowColor='rgba(0,0,0,.45)';x.shadowBlur=Math.max(2,W*.004);x.shadowOffsetY=Math.max(1,W*.0015)}
  let w,h,drawAt;if(WM.logo){w=W*sz*3;h=w*WM.logo.h/WM.logo.w;drawAt=(X,Y)=>x.drawImage(WM.logo.img,X,Y,w,h)}
  else{const fs=Math.max(10,Math.round(Math.min(W,H)*sz));x.font=`700 ${fs}px Inter,Arial,sans-serif`;x.fillStyle=col;x.textBaseline='top';const t=$('#wTxt').value||'©';w=x.measureText(t).width;h=fs;drawAt=(X,Y)=>x.fillText(t,X,Y)}
  if(pos==='tile'){x.translate(W/2,H/2);x.rotate(-Math.PI/7);const sx=w*1.8,sy=h*4;for(let Y=-H;Y<H;Y+=sy)for(let X=-W;X<W;X+=sx)drawAt(X+((Y/sy)%2?sx/2:0),Y)}
  else{const X=pos.includes('l')?m:pos.includes('r')?W-m-w:(W-w)/2,Y=pos.includes('t')?m:pos.includes('b')?H-m-h:(H-h)/2;drawAt(X,Y)}x.restore()}
function drawW(){const it=WM.list[WM.cur];if(!it)return;const c=$('#wCv'),k=Math.min(1,1000/it.w,(innerHeight*.65)/it.h),W=Math.round(it.w*k),H=Math.round(it.h*k);c.width=W;c.height=H;const x=ctx(c);x.drawImage(it.img,0,0,W,H);stamp(x,W,H);
  $('#wStrip').innerHTML=WM.list.map((t,i)=>`<button data-i="${i}" class="${i===WM.cur?'on':''}"><img src="${t.url}" alt=""></button>`).join('');$('#wSzV').textContent=$('#wSz').value;$('#wOpV').textContent=$('#wOp').value}
$('#wStrip').addEventListener('click',e=>{const b=e.target.closest('button');if(b){WM.cur=+b.dataset.i;drawW()}});
['#wTxt','#wSz','#wOp','#wCol','#wPos','#wSh'].forEach(s=>$(s).addEventListener('input',drawW));
$('#wGo').addEventListener('click',async()=>{if(!WM.list.length)return toast('Add photos first');const out=[];for(const it of WM.list){const c=cv(it.w,it.h),x=ctx(c);x.drawImage(it.img,0,0);stamp(x,it.w,it.h);out.push([`${base(it.name)}-wm.jpg`,await toBlob(c,'image/jpeg',.93)])}downloadMany(out)});

/* ================= COLOUR PALETTE ================= */
const hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
let PAL=null;
async function setPal(f){const[it]=await loadAll([f]);if(!it)return;PAL=it;$('#pDrop').classList.add('hide');const im=$('#pImg');im.src=it.url;im.classList.remove('hide');palette()}
bindDrop($('#pDrop'),$('#pFile'),fs=>setPal(fs[0]));
$('#pN').addEventListener('change',palette);
function palette(){if(!PAL)return;const k=+$('#pN').value,s=Math.min(1,160/Math.max(PAL.w,PAL.h)),w=Math.max(1,Math.round(PAL.w*s)),h=Math.max(1,Math.round(PAL.h*s)),c=cv(w,h);ctx(c).drawImage(PAL.img,0,0,w,h);
  const d=ctx(c).getImageData(0,0,w,h).data,px=[];for(let i=0;i<d.length;i+=4)if(d[i+3]>200)px.push([d[i],d[i+1],d[i+2]]);
  // k-means++ in RGB
  let cen=[px[Math.floor(px.length/2)]];while(cen.length<k){let best=null,bd=-1;for(let i=0;i<px.length;i+=7){const p=px[i];let m=1e9;for(const q of cen){const e=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;if(e<m)m=e}if(m>bd){bd=m;best=p}}cen.push(best)}
  cen=cen.map(c2=>[...c2]);let cnt=[];for(let it=0;it<10;it++){const s2=cen.map(()=>[0,0,0]);cnt=cen.map(()=>0);for(const p of px){let bi=0,m=1e9;cen.forEach((q,i)=>{const e=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;if(e<m){m=e;bi=i}});s2[bi][0]+=p[0];s2[bi][1]+=p[1];s2[bi][2]+=p[2];cnt[bi]++}
    cen=cen.map((q,i)=>cnt[i]?s2[i].map(v=>v/cnt[i]):q)}
  const ord=cen.map((c2,i)=>({c:c2,n:cnt[i]})).sort((a,b)=>b.n-a.n);
  $('#pOut').innerHTML=ord.map(({c:c2,n})=>{const h2=hex(c2);return`<div class="sw"><button style="background:${h2}" data-h="${h2}" aria-label="Copy ${h2}"></button><div><span>${h2.toUpperCase()} <span class="small muted">${Math.round(n/px.length*100)}%</span></span><button data-x="${h2}" title="Check contrast with this colour" aria-label="Send ${h2} to contrast checker">→</button></div></div>`}).join('')}
$('#pOut').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.h)copy(b.dataset.h.toUpperCase(),b.dataset.h.toUpperCase()+' copied');if(b.dataset.x){$('#xBg').value=b.dataset.x;contrast();location.hash='tools-contrast'}});

/* ================= CONTRAST CHECK ================= */
const lum=h=>{const v=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
function contrast(){const f=$('#xFg').value,b=$('#xBg').value,L1=lum(f),L2=lum(b),r=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);$('#xPrev').style.background=b;$('#xPrev').style.color=f;$('#xR').textContent=r.toFixed(2)+' : 1';
  const rows=[['Normal text · AA',4.5],['Large text · AA',3],['Normal text · AAA',7],['Large text · AAA',4.5],['Icons and graphics',3]];
  $('#xRes').innerHTML=rows.map(([n,t])=>`<div class="xr"><span>${n} (${t}:1)</span><span class="${r>=t?'pass':'fail'}">${r>=t?'Pass':'Fail'}</span></div>`).join('')+`<p class="small muted" style="margin-top:10px">${r>=4.5?'Comfortable to read, even small text.':r>=3?'Fine for big headlines only. Make small text darker or lighter.':'Hard to read. Pick colours further apart.'}</p>`}
['#xFg','#xBg'].forEach(s=>$(s).addEventListener('input',contrast));$('#xSw').addEventListener('click',()=>{const a=$('#xFg').value;$('#xFg').value=$('#xBg').value;$('#xBg').value=a;contrast()});contrast();

export { route };

/* Retrace · guided tutorial: spotlights each part of the page and explains it, step by step */
import { $, frame } from './util.js?v=11';
import { demo, S } from './ui.js?v=11';

const CHECK=[
  {t:'Welcome to Retrace',d:'Retrace compares your original photos with a finished design and shows what was changed in them: logos removed, swapped or recoloured, objects added or painted out. Colour grading and filters are ignored. This tour takes about a minute.'},
  {el:'#zP',t:'1. Add the raw photos',d:'Drop the original photos here, click to browse, or paste them. These are the untouched files from the camera or photographer. You can add several at once.'},
  {el:'#zP',t:'2. Mark the logos that matter (optional)',d:'Each photo gets a target button. Tap it and drag boxes around logos, signs or products. Retrace then gives each one its own status: intact, removed, changed, recoloured or hidden by the layout.'},
  {el:'#zD',t:'3. Add the design',d:'Drop the poster, post, ad or layout that uses those photos. Export it at the best quality you have. Photos can be scaled, cropped by a frame, mirrored or filtered.'},
  {el:'#workspace .ctl',t:'4. Settings',d:'Sensitivity decides how small a difference gets flagged. Precise is slower but catches finer detail. Turn off local recolouring if you only care about shapes.'},
  {el:'#go',t:'5. Analyse',d:'Press Analyse (or the A key). The pixel comparison runs in your browser. Images are sent out only if you connect and run the AI inspection.'},
  {el:'#aiSet',t:'AI inspection (optional)',d:'Finds what pixels can\'t show: melted engravings, wrong hands, badly redrawn logos, leftover cut-out edges. It also works when the design was made from a different picture. Connect it once and it runs with every check.'},
  {el:'#results',t:'6. Read the results',d:'Every photo gets a card: where it sits in the design, a verdict, a viewer that marks each change on the design, and before/after crops of every change and every marked logo.'},
  {t:'Want to see it in action?',d:'Retrace can generate a sample poster made from three photos: a shop sign with its logo painted out, a drink can with a changed wordmark and a recoloured badge, and a filtered landscape with no changes. Then the tour walks you through the real results.',demo:true}];
const RESULTS=[
  {el:'#resBody .over',t:'The overview',d:'How many changes were found and how many photos were affected, plus the design with each photo outlined where it was found.'},
  {el:'.pc .badge',t:'The verdict',d:'"Content changed", "No content changes" or "Not found in design". Filters alone never make a photo count as changed.'},
  {el:'.pc .modes',t:'Ways to look',d:'Changes marks each area on the design. Side by side, Swipe, Onion skin and Blink compare the original with the design. Shape map and Colour map show where the content differs. Keys 1 to 9 switch modes.'},
  {el:'.pc .tiles',t:'Change types',d:'Removed: something from the photo is gone. Added: something new sits on the photo. Changed: redrawn or replaced. Recoloured: same shape, different colour.'},
  {el:'.pc .gal',t:'Marked logos',d:'Each logo you marked, original next to design, with its status. Here the shop sign logo was painted out.'},
  {el:'.pc',t:'Changes found',d:'Below the logos, every changed area gets its own before/after crop. Hover one to highlight it in the viewer. Use Adjust placement if a photo was found in the wrong spot.'},
  {el:'#exp',t:'Save and share',d:'Download an HTML report with all crops, the data as JSON, or a summary. Past checks are kept in History on this device.'},
  {t:'That\'s it',d:'Clear the sample with the Clear buttons and add your own photos and design. You can open this tutorial again at any time from the Tutorial button.'}];
const TOOLS=[
  {el:'.tpick',t:'Social tools',d:'Handy helpers for before you publish. Pick a tool here. Everything runs in your browser, and you can paste images straight in.'},
  {el:'#cStage',t:'Crop: add photos',d:'Drop one or more photos. Drag the frame to move it, drag a corner to resize it, or nudge it with the arrow keys.',tool:'crop'},
  {el:'#cRatios',t:'Pick a ratio',d:'9:16 for stories and reels, 4:5 for portrait posts, 3:4, 1:1 and more. Custom lets you type any ratio.',tool:'crop'},
  {el:'#cPlat',t:'Or pick a platform',d:'Sets the exact ratio and pixel size for Instagram, TikTok, Facebook, X, LinkedIn, YouTube, Pinterest and others.',tool:'crop'},
  {el:'#cOv',t:'Safe zones',d:'Show where the app\'s buttons and captions will cover the image, the rule of thirds, the profile grid crop or the profile-picture circle.',tool:'crop'},
  {el:'#cGo',t:'Download',d:'Download the current crop, or crop every photo you added with the same settings.',tool:'crop'},
  {el:'.tpick',t:'More tools',d:'Compress & convert shrinks files and strips location data. Caption counter checks the limits for each platform. Carousel & grid splits wide images. Watermark, Colour palette and Contrast check help with branding.'}];

const DETECT=[
  {el:'#dtZone',t:'AI Detection',d:'Add one photo or design, no original needed. You can drop it, click to browse, or paste it.'},
  {el:'#dtCtxF',t:'Say what it is (optional)',d:'A few words such as the club, the competition and the season help the AI know which logos to expect.'},
  {el:'#aiSet',t:'Automatic AI (optional)',d:'You can check for free with any AI chat: Retrace gives you the instructions and reads the answer. Add a key here only if you want one-click checks.'},
  {el:'#dtGo',t:'Detect errors',d:'It lists every club crest, sponsor and badge, then zooms in on each one for a second look. Red circles are clear errors, yellow ones are suspicions to check against the official logo.'}];

let steps=[],k=0,root=null,hole=null,tip=null,dims=[],raf=0,busy=false;
function build(){root=document.createElement('div');root.className='tour';root.innerHTML='<div class="tour-dim"></div><div class="tour-dim"></div><div class="tour-dim"></div><div class="tour-dim"></div><div class="tour-hole"></div><div class="tour-tip" role="dialog" aria-modal="true" aria-live="polite"></div>';document.body.append(root);
  hole=root.querySelector('.tour-hole');tip=root.lastChild;dims=[...root.querySelectorAll('.tour-dim')];root.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;if(a==='next')go(k+1);else if(a==='back')go(k-1);else if(a==='end')end();else if(a==='demo')runDemo()})}
function target(){const s=steps[k];return s.el?document.querySelector(s.el):null}
function dim(x,y,w,h){const vw=innerWidth,vh=innerHeight,R=[[0,0,vw,y],[0,y+h,vw,vh-y-h],[0,y,x,h],[x+w,y,vw-x-w,h]];dims.forEach((d,i)=>{const[a,b,c,e]=R[i];d.style.cssText=`left:${a}px;top:${b}px;width:${Math.max(0,c)}px;height:${Math.max(0,e)}px`})}
function place(){if(!root)return;const el=target(),vw=innerWidth,vh=innerHeight,pad=8;
  if(!el){hole.style.cssText=`left:${vw/2}px;top:${vh/2}px;width:0;height:0;opacity:0`;dim(vw/2,vh/2,0,0);tip.style.left=Math.max(12,(vw-tip.offsetWidth)/2)+'px';tip.style.top=Math.max(12,(vh-tip.offsetHeight)/2)+'px';return}
  const r=el.getBoundingClientRect(),x=Math.max(4,r.left-pad),y=Math.max(4,r.top-pad),w=Math.min(vw-8,r.width+pad*2),h=Math.min(vh-8,r.height+pad*2);
  hole.style.cssText=`left:${x}px;top:${y}px;width:${w}px;height:${h}px`;dim(x,y,w,h);
  const tw=tip.offsetWidth,th=tip.offsetHeight;let ty=y+h+12;if(ty+th>vh-12)ty=y-th-12;if(ty<12)ty=Math.max(12,vh-th-12);
  tip.style.left=Math.min(vw-tw-12,Math.max(12,x+w/2-tw/2))+'px';tip.style.top=ty+'px'}
function loop(){place();raf=requestAnimationFrame(loop)}
async function go(i){if(busy)return;if(i<0)return;if(i>=steps.length)return end();k=i;const s=steps[k];
  if(s.tool&&location.hash!=='#tools-'+s.tool)location.hash='tools-'+s.tool;await frame();
  const el=target();if(el){const r=el.getBoundingClientRect();if(r.top<80||r.bottom>innerHeight-40)el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:r.height>innerHeight*.6?'start':'center'})}
  const last=k===steps.length-1;
  tip.innerHTML=`<div class="tour-n">${k+1} / ${steps.length}</div><h3>${s.t}</h3><p>${s.d}</p><div class="tour-b">
    ${k>0?'<button class="btn sm" data-a="back">Back</button>':'<button class="btn sm" data-a="end">Skip</button>'}
    ${s.demo?'<button class="btn sm" data-a="end">Finish</button><button class="btn sm pri" data-a="demo">Show me with samples</button>':`<button class="btn sm pri" data-a="next">${last?'Done':'Next'}</button>`}</div>`;
  tip.classList.remove('in');void tip.offsetWidth;tip.classList.add('in');tip.querySelector('.pri')?.focus({preventScroll:true})}
async function runDemo(){busy=true;tip.innerHTML='<h3>Generating the sample…</h3><p>Building three photos and a poster, then analysing them. This takes a few seconds.</p>';place();
  try{await demo()}catch(e){}busy=false;
  if(!S.res?.items?.length){end();return}
  steps=RESULTS;document.querySelectorAll('.reveal').forEach(e=>e.classList.add('in'));await new Promise(r=>setTimeout(r,500));go(0)}
function key(e){if(!root||busy)return;if(e.key==='Escape')end();else if(e.key==='ArrowRight'||e.key==='Enter'&&!e.target.closest('button')){e.preventDefault();if(!steps[k].demo)go(k+1)}else if(e.key==='ArrowLeft')go(k-1);e.stopImmediatePropagation()}
export function start(){if(root)end();const tools=document.body.dataset.view==='tools';steps=tools?TOOLS:document.body.dataset.view==='detect'?DETECT:CHECK;if(!tools&&location.hash.startsWith('#tools'))location.hash='workspace';
  build();addEventListener('keydown',key,true);document.body.classList.add('touring');loop();go(0)}
function end(){cancelAnimationFrame(raf);root?.remove();root=null;removeEventListener('keydown',key,true);document.body.classList.remove('touring')}
document.addEventListener('click',e=>{if(e.target.closest('[data-tour]'))start();else if(e.target.closest('[data-demo]'))demo()});

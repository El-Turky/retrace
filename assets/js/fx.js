/* Retrace · fx — motion text, background animation and scroll reveals */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas } from './util.js';

function typeText(el,t){clearInterval(el._h);if(RM){el.textContent=t;return}let i=0;el.textContent='';el._h=setInterval(()=>{el.textContent=t.slice(0,++i);if(i>=t.length)clearInterval(el._h)},14)}
function countTo(el,to,dur=900){const from=+el.dataset.v||0;el.dataset.v=to;if(RM){el.textContent=to;return}const t0=performance.now();const st=t=>{const k=clamp((t-t0)/dur),e=1-Math.pow(1-k,3);el.textContent=Math.round(from+(to-from)*e);if(k<1)requestAnimationFrame(st)};requestAnimationFrame(st)}
const GL='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&';
function scramble(el,text,dur=900){if(RM){el.textContent=text;return}const t0=performance.now();clearInterval(el._s);el._s=setInterval(()=>{const k=clamp((performance.now()-t0)/dur),n=Math.floor(k*text.length);
  el.textContent=text.slice(0,n)+[...text.slice(n)].map(ch=>ch===' '?' ':GL[Math.random()*GL.length|0]).join('');if(k>=1){clearInterval(el._s);el.textContent=text}},40)}
/* ================= motion & ambience ================= */
// hero letters
{const h=$('#h1'),rot=$('#rot');const parts=[];h.childNodes.forEach(n=>parts.push(n));h.textContent='';let d=0;
  for(const n of parts){if(n.nodeType===3){for(const w of n.textContent.split(/(\s+)/)){if(/^\s+$/.test(w)){h.append(' ');continue}const s=document.createElement('span');s.style.whiteSpace='nowrap';for(const ch of w){const c=document.createElement('span');c.className='ch';c.textContent=ch;c.style.animationDelay=(d+=.028)+'s';c.setAttribute('aria-hidden','true');s.append(c)}h.append(s)}}
    else{n.style.opacity=0;n.style.transition='opacity .6s';setTimeout(()=>n.style.opacity=1,(d+.3)*1000);h.append(n)}}
  const words=['real photos','original pixels','own camera','true grain'];let wi=0;if(!RM)setInterval(()=>{wi=(wi+1)%words.length;scramble(rot,words[wi],700)},3200)}
$('#marq').innerHTML=(()=>{const w=['Structural similarity','Grain residual','Texture coherence','Edge alignment','Perceptual hash','Error level analysis','Noise consistency','Frequency spectrum','Colour-graded diff','EXIF and XMP','C2PA credentials','Mirrored search'];const s=w.map(t=>`<span>${t}</span><i>✦</i>`).join('');return s+s})();
countTo($('#stB'),12,1400);
const STEPS=[['Locate','Each photo is searched across the design at 34 scales with correlation matching, then refined to sub-pixel accuracy. Mirrored copies are tried too.'],['Match colour','Histograms are matched channel by channel so grading, filters and white-balance changes don\'t count as manipulation.'],['Compare structure','SSIM and edge alignment show whether shapes, light and outlines are where the camera put them.'],['Read the grain','The band-pass residual of a real photo is its fingerprint. Re-use keeps it; AI re-generation invents a new one.'],['Mark changes','Colour-compensated differences above your sensitivity are grouped into regions, the usual footprint of generative fill.'],['Inspect the file','Metadata, IPTC AI labels, C2PA credentials, error level, noise consistency and the frequency spectrum of the design itself.']];
$('#steps').innerHTML=STEPS.map(s=>`<div class="stp"><h3>${s[0]}</h3><p>${s[1]}</p></div>`).join('');
// reveal on scroll
const io='IntersectionObserver'in window?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');e.target.querySelectorAll('.track i[data-w]').forEach(t=>t.style.width=t.dataset.w+'%');io.unobserve(e.target)}}),{threshold:.08}):null;
function observe(){$$('.reveal:not(.in)').forEach(el=>io?io.observe(el):el.classList.add('in'))}
// nav highlight
const secs=['workspace','results','forensics','history','method'];addEventListener('scroll',()=>{let cur=secs[0];for(const s of secs){const el=$('#'+s);if(el&&el.getBoundingClientRect().top<140)cur=s}$$('nav a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+cur))},{passive:true});
// background: drifting nodes + light leak
{const c=$('#bg'),x=c.getContext('2d');let W,H,pts=[],mx=.5,my=.3;const dpr=Math.min(2,devicePixelRatio||1);
  const rs=()=>{W=c.width=innerWidth*dpr;H=c.height=innerHeight*dpr;pts=Array.from({length:Math.min(70,Math.round(innerWidth/22))},()=>({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.25*dpr,vy:(Math.random()-.5)*.25*dpr,r:(Math.random()*1.6+.4)*dpr}))};
  rs();addEventListener('resize',rs);addEventListener('pointermove',e=>{mx=e.clientX/innerWidth;my=e.clientY/innerHeight},{passive:true});
  const light=()=>getComputedStyle(document.documentElement).getPropertyValue('color-scheme').includes('light')&&!document.documentElement.dataset.theme?.includes('dark');
  let t=0;const loop=()=>{t+=.004;x.clearRect(0,0,W,H);const lt=matchMedia('(prefers-color-scheme: light)').matches&&document.documentElement.dataset.theme!=='dark'||document.documentElement.dataset.theme==='light';
    const g=x.createRadialGradient(W*(.2+mx*.25+Math.sin(t)*.05),H*(.15+my*.2),0,W*.3,H*.2,W*.6);g.addColorStop(0,lt?'rgba(255,91,58,.10)':'rgba(255,91,58,.13)');g.addColorStop(1,'rgba(255,91,58,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
    const g2=x.createRadialGradient(W*(.85-mx*.1),H*(.8+Math.cos(t*1.3)*.05),0,W*.85,H*.8,W*.5);g2.addColorStop(0,'rgba(53,208,180,.07)');g2.addColorStop(1,'rgba(53,208,180,0)');x.fillStyle=g2;x.fillRect(0,0,W,H);
    const ink=lt?'21,21,21':'238,236,231';
    for(const p of pts){p.x+=p.vx;p.y+=p.vy;if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1}
    for(let i=0;i<pts.length;i++){const a=pts[i];x.fillStyle=`rgba(${ink},.35)`;x.beginPath();x.arc(a.x,a.y,a.r,0,7);x.fill();
      for(let j=i+1;j<pts.length;j++){const b=pts[j],d=Math.hypot(a.x-b.x,a.y-b.y),lim=150*dpr;if(d<lim){x.strokeStyle=`rgba(${ink},${(1-d/lim)*.09})`;x.lineWidth=dpr;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke()}}}
    if(!RM)requestAnimationFrame(loop)};loop()}

export { countTo, scramble, typeText, observe };

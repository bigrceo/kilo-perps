// Motion layer shared by every page: word-by-word headlines, image wipes, drawn hairlines,
// a light that follows the pointer on panels, magnetic buttons, a scroll progress line.
(()=>{if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const d=document,R=d.documentElement;R.classList.add('mo');
// 1. headlines split into words (keeps <em> colouring)
const split=el=>{if(el.dataset.split)return;el.dataset.split=1;let n=0;const walk=node=>{for(const c of [...node.childNodes]){if(c.nodeType===3){const f=d.createDocumentFragment();c.textContent.split(/(\s+)/).forEach(w=>{if(!w)return;if(/^\s+$/.test(w)){f.appendChild(d.createTextNode(' '));return}const o=d.createElement('span');o.className='w';const i=d.createElement('span');i.textContent=w;i.style.transitionDelay=(n++*55)+'ms';o.appendChild(i);f.appendChild(o)});c.replaceWith(f)}else if(c.nodeType===1&&c.tagName!=='BR')walk(c)}};walk(el)};
d.querySelectorAll('h1,h2,.state').forEach(split);
// 2. pictures wipe open; section rules draw themselves
d.querySelectorAll('.ph,.panes,.film,.cta,.plate').forEach(e=>e.classList.add('wipe'));
d.querySelectorAll('section,.stats,.band,.duo,.calc').forEach(e=>e.classList.add('rule'));
const seen=()=>{for(const e of d.querySelectorAll('h1,h2,.state,.wipe,.rule')){if(e.classList.contains('on'))continue;const r=e.getBoundingClientRect();if(r.top<innerHeight*.9&&r.bottom>0)e.classList.add('on')}};
// 3. scroll progress line
const bar=d.createElement('i');bar.className='prog';d.body.appendChild(bar);
const prog=()=>{const h=R.scrollHeight-innerHeight;bar.style.transform='scaleX('+(h>0?scrollY/h:0)+')'};
addEventListener('scroll',()=>{seen();prog()},{passive:true});addEventListener('resize',seen);let k=0;const t=setInterval(()=>{seen();if(++k>25)clearInterval(t)},120);seen();prog();
// 4. a soft light follows the pointer inside panels
d.addEventListener('pointermove',e=>{const p=e.target.closest&&e.target.closest('.desk,.panel,.stack>div,.calc,.cta,.panes');if(!p)return;const r=p.getBoundingClientRect();p.style.setProperty('--mx',(e.clientX-r.left)+'px');p.style.setProperty('--my',(e.clientY-r.top)+'px');p.classList.add('lit')},{passive:true});
// 5. magnetic buttons
d.querySelectorAll('.btn').forEach(b=>{b.addEventListener('pointermove',e=>{const r=b.getBoundingClientRect();b.style.transform='translate('+((e.clientX-r.left-r.width/2)*.18)+'px,'+((e.clientY-r.top-r.height/2)*.3)+'px)'});b.addEventListener('pointerleave',()=>{b.style.transform=''})});
// 6. numbers roll when live data lands
const roll=el=>{const m=el.textContent.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);if(!m||el.dataset.r===el.textContent)return;const to=parseFloat(m[2].replace(/,/g,'')),dec=(m[2].split('.')[1]||'').length,t0=performance.now(),final=el.textContent;el.dataset.r=final;if(!isFinite(to)||to===0)return;(function f(t){const p=Math.min(1,(t-t0)/900),e=1-Math.pow(1-p,3);el.textContent=p<1?m[1]+(to*e).toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+m[3]:final;if(p<1)requestAnimationFrame(f)})(t0)};
const mo=new MutationObserver(ms=>{for(const m of ms){const el=m.target.nodeType===1?m.target:m.target.parentElement;if(el&&el.matches&&el.matches('.stats b,.band b,.facts b,.kv dd')&&!el.querySelector('.skel')&&!el._rolling){el._rolling=1;mo.disconnect();roll(el);setTimeout(()=>{el._rolling=0;watch()},950)}}});
const watch=()=>d.querySelectorAll('.stats b,.band b,.facts b,.kv dd').forEach(e=>mo.observe(e,{childList:true,characterData:true,subtree:true}));watch();
})();

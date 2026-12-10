/* Single brand config. Change name, ticker, colour, links, contract and CA here only. */
window.BRAND={
  name:'KILO',
  ticker:'KILO',
  tagline:'The HLP of Elysium. Degens trade 1000x on Hyperliquid prices, the house keeps their losses and 70% of fees; 30% buys back $KILO.',
  accent:'#FF4B2B',
  x:'https://x.com/kiloperps',
  github:'https://github.com/bigrceo/kilo-perps',
  perps:'0x1A9c47c5024Ecb03CBA5b233Cd47cE88c35ab787', /* KiloPerps address, set by scripts/set-perps.sh */
  ca:'0xa59980b879d421b32de7de5f879071b93a150f92',    /* token, set by scripts/set-ca.sh */
  usdc:'0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65',
  rpc:'https://rpc.elysium.kinetiq.xyz',
  chainId:99901,
  api:'https://kilo-ely.qubit-web.workers.dev'
};
/* Mark: an eclipse, a dark body with a crescent of light. */
window.BRAND.logo='<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><circle cx="35" cy="32" r="25" fill="#FFE9D6"/><circle cx="29" cy="32" r="25" fill="currentColor"/></svg>';
(()=>{const b=window.BRAND,d=document;
const XI='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9zm-1.3 19.5h2L6.5 3.2H4.3z"/></svg>';
const GI='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"/></svg>';
const social=()=>(b.x?`<a href="${b.x}" target="_blank" rel="noopener" aria-label="${b.name} on X">${XI}</a>`:'')+(b.github?`<a href="${b.github}" target="_blank" rel="noopener" aria-label="${b.name} on GitHub">${GI}</a>`:'');
d.documentElement.style.setProperty('--signal',b.accent);
const apply=()=>{d.title=d.title.replace(/BRAND/g,b.name);
for(const el of d.querySelectorAll('[data-brand]'))el.textContent=b[el.dataset.brand]||el.textContent;
for(const el of d.querySelectorAll('header[data-nav]')){const here=location.pathname.replace(/\/$/,'')||'/';const L=[['/','Home'],['/trade','Trade'],['/vault','House vault'],['/docs','Docs'],['/integrate','Integrate']];el.className='top';el.id='top';el.innerHTML=`<div class="top-in"><a class="brand" href="/" aria-label="Home"></a><nav aria-label="Main">${L.map(([h,t])=>`<a href="${h}"${h===here?' aria-current="page"':''}>${t}</a>`).join('')}</nav>${b.ca?`<button class="navca" type="button" data-copy="${b.ca}" aria-label="Copy contract address">CA <b>${b.ca.slice(0,6)}…${b.ca.slice(-4)}</b> <i>Copy</i></button>`:''}<span data-social></span><a class="btn sm" href="/trade">Open the desk</a><button class="burger" aria-label="Menu" aria-expanded="false"><i></i><i></i></button></div><div class="drawer">${L.map(([h,t])=>`<a href="${h}">${t}</a>`).join('')}</div>`;el.querySelector('.burger').onclick=e=>{const o=el.classList.toggle('open');e.currentTarget.setAttribute('aria-expanded',o)}}
for(const el of d.querySelectorAll('.brand'))if(!el.querySelector('.logo'))el.insertAdjacentHTML('afterbegin',b.logo);
for(const el of d.querySelectorAll('[data-social]'))el.innerHTML=social();
for(const el of d.querySelectorAll('footer[data-site]'))el.innerHTML=`<div class="sf-brand"><a href="/" class="brand sf-name">${b.logo}<b>${b.name}</b></a><p>${b.tagline}</p></div><nav class="sf-links" aria-label="Footer"><a href="/trade">Trade</a><a href="/vault">House vault</a><a href="/docs">Docs</a><a href="/integrate">Integrate</a><a href="/changelog">Changelog</a><a href="/docs#risks">Risks</a></nav><div class="sf-social">${social()}</div><p class="sf-small">Prices: Hyperliquid public API, signed for the contract. Vault and positions: KiloPerps on Elysium (chain 99901), read live from the RPC. Nothing simulated.${b.perps?` · Contract <span class="sf-ca">${b.perps}</span>`:''}${b.ca?` · $${b.ticker} <span class="sf-ca">${b.ca}</span>`:''}</p>`;
const ca=d.getElementById('caValue');if(ca&&b.ca){ca.textContent=b.ca;ca.closest('[data-ca]').hidden=false}};
d.readyState==='loading'?d.addEventListener('DOMContentLoaded',apply):apply();})();

document.addEventListener('click',e=>{const t=e.target.closest('.navca');if(!t)return;navigator.clipboard&&navigator.clipboard.writeText(t.dataset.copy);const i=t.querySelector('i');i.textContent='Copied';setTimeout(()=>i.textContent='Copy',1400)});

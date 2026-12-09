(()=>{const B=window.BRAND,NIL=document.createElement('div'),$=id=>document.getElementById(id)||NIL,HAS=id=>!!document.getElementById(id),M=['BTC','ETH','HYPE','SOL'];
const pad=h=>h.replace(/^0x/,'').padStart(64,'0'),U=n=>pad(BigInt(n).toString(16));
const usd=(v,d=2)=>'$'+(Number(v)/1e6).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const short=v=>{const n=Number(v)/1e6;return '$'+(n>=1e6?(n/1e6).toFixed(2)+'M':n>=1e3?(n/1e3).toFixed(1)+'K':n.toFixed(0))};
const fp=p=>p>=1000?p.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):p.toFixed(p>=10?3:4);
async function rpc(method,params,tries=4){for(let i=0;i<tries;i++){try{const r=await fetch(B.rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});const j=await r.json();if(j.result!==undefined)return j.result;throw new Error(j.error?.message||'rpc')}catch(e){if(i===tries-1)throw e;await new Promise(s=>setTimeout(s,500*(i+1)))}}}
const call=(to,data)=>rpc('eth_call',[{to,data},'latest']);
const words=h=>{h=h.slice(2);const o=[];for(let i=0;i<h.length;i+=64)o.push(BigInt('0x'+h.slice(i,i+64)));return o};
const hl=body=>fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
let mk='BTC',side='long',mids={},series=[],acct=null,pos=[],room=null;
const FEE=4n;
$('mk').innerHTML=M.map(m=>`<button type="button" data-mk="${m}" aria-pressed="${m===mk}"><b>${m}</b><span id="m-${m}">–</span></button>`).join('');
function quote(){const lev=BigInt($('lev').value||'1'),v=parseFloat($('amt').value||'0'),a=isFinite(v)&&v>0?BigInt(Math.round(v*1e6)):0n;
const fee=a*lev*FEE/10000n,net=a>fee?a-fee:0n,size=net*lev,cfee=size*FEE/10000n,buf=net>cfee?net-cfee:0n;const p=+mids[mk]||0;
const move=size>0n?p*Number(buf)/Number(size):0,liq=side==='long'?p-move:p+move;return{lev,a,fee,net,size,liq,p,ok:a>=1000000n&&a<=500000000n&&fee<a}}
function draw(){const q=quote();$('lv').textContent=q.lev;$('lev').style.setProperty('--f',(Number(q.lev)/10)+'%');
document.querySelectorAll('[data-side]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.side===side));
document.querySelectorAll('[data-mk]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mk===mk));
$('q-size').textContent=usd(q.size,0);$('q-fee').textContent=usd(q.fee);$('q-liq').textContent=q.p&&q.size>0n?'$'+fp(q.liq)+' ('+(Math.abs(q.liq-q.p)/q.p*100).toFixed(3)+'%)':'–';
$('q-loss').textContent=usd(q.a);$('q-max').textContent='+'+usd(q.net*10n);
const g=$('go');g.className='btn '+side;
if(!B.perps){g.textContent='Desk opens at launch';g.disabled=true}else if(!acct){g.textContent='Connect wallet';g.disabled=false}
else{g.textContent=(side==='long'?'Long ':'Short ')+mk+' '+q.lev+'x';g.disabled=!q.ok||(room!==null&&room>0n&&q.net>room)}
if(!q.ok&&q.a>0n)say(q.fee>=q.a?'At this leverage the fee would take the whole margin. Lower the leverage.':'Margin must be between 1 and 500 USDC.','err');else if($('msg').className.includes('err'))say('')}
function chart(){if(!HAS('cv'))return;const c=$('cv'),r=c.getBoundingClientRect(),d=devicePixelRatio||1;if(!r.width)return;c.width=r.width*d;c.height=r.height*d;const x=c.getContext('2d');x.scale(d,d);if(series.length<2)return;
const l0=Math.min(...series),h0=Math.max(...series),m=(h0-l0)*.18||1,lo=l0-m,hi=h0+m,W=r.width,H=r.height,pd=22,y=v=>pd+(H-2*pd)*(1-(v-lo)/((hi-lo)||1)),X=i=>i*(W-70)/(series.length-1);
const s=getComputedStyle(document.documentElement).getPropertyValue('--signal').trim()||'#FF4B2B';
const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(255,75,43,.10)');g.addColorStop(1,'rgba(255,75,43,0)');
x.beginPath();series.forEach((v,i)=>i?x.lineTo(X(i),y(v)):x.moveTo(X(i),y(v)));x.lineTo(X(series.length-1),H);x.lineTo(0,H);x.fillStyle=g;x.fill();
x.beginPath();series.forEach((v,i)=>i?x.lineTo(X(i),y(v)):x.moveTo(X(i),y(v)));x.shadowColor='rgba(255,75,43,.6)';x.shadowBlur=14;x.strokeStyle=s;x.lineWidth=1.6;x.lineJoin='round';x.stroke();x.shadowBlur=0;
const lx=X(series.length-1),ly=y(series[series.length-1]);x.setLineDash([3,5]);x.strokeStyle='rgba(255,255,255,.25)';x.lineWidth=1;x.beginPath();x.moveTo(0,ly);x.lineTo(W,ly);x.stroke();x.setLineDash([]);
x.fillStyle='#fff';x.beginPath();x.arc(lx,ly,4,0,7);x.fill();x.fillStyle='rgba(255,75,43,.25)';x.beginPath();x.arc(lx,ly,7+2*Math.sin(Date.now()/400),0,7);x.fill();
const q=quote();if(q.p&&q.size>0n&&q.liq>lo&&q.liq<hi){const yy=y(q.liq);x.strokeStyle='rgba(255,107,87,.8)';x.beginPath();x.moveTo(0,yy);x.lineTo(W,yy);x.stroke();x.fillStyle='rgba(255,107,87,.9)';x.font='11px Inter';x.fillText('LIQ',W-30,yy-5)}}
async function candles(){try{const now=Date.now(),d=await hl({type:'candleSnapshot',req:{coin:mk,interval:'5m',startTime:now-6*3600e3,endTime:now}});series=d.map(c=>+c.c);chart()}catch(e){setTimeout(candles,2500)}}
async function tick(){try{const all=await hl({type:'allMids'});for(const m of M){mids[m]=all[m];const el=$('m-'+m);if(el)el.textContent='$'+fp(+all[m])}
$('px').textContent='$'+fp(+mids[mk]);if(HAS('tape')){const T=['BTC','ETH','HYPE','SOL','XRP','DOGE','SUI','AVAX','LINK','BNB','AAVE','TAO'].filter(c=>all[c]),h=T.map(c=>'<span><b>'+c+'</b>$'+fp(+all[c])+(M.includes(c)?'<i>1000x</i>':'')+'</span>').join('');const el=$('tape');if(!el.dataset.n){el.innerHTML=h+h;el.dataset.n=1}else{const sp=el.querySelectorAll('span');T.concat(T).forEach((c,i)=>{if(sp[i])sp[i].childNodes[1].nodeValue='$'+fp(+all[c])})}}if(series.length){series[series.length-1]=+mids[mk]}draw();chart();if(pos.length)rows()}catch(e){}}
async function load(){if(!B.perps)return;
try{const p=B.perps,[va,vol,fees,cnt,sp,res,rm]=await Promise.all(['0x51e596e0','0xc618a1e4','0xa2879e72','0xe7702d05','0x87269729','0xfe60d12c','0x3433523e'].map(s=>call(p,s)));
room=BigInt(rm);const LIVE=BigInt(va)>0n;if(LIVE){$('s-vault').textContent=short(BigInt(va));$('l-vault').textContent='House vault';$('s-vol').textContent=short(BigInt(vol));$('l-vol').textContent='Volume traded';$('s-fees').textContent=usd(BigInt(fees));$('l-fees').textContent='Fees paid';$('l-open').textContent='Open positions'}
$('h-assets').textContent=BigInt(va)>0n?usd(BigInt(va)):'Filled by creator fees';$('h-price').textContent=(Number(BigInt(sp))/1e18).toFixed(4)+' USDC';$('h-res').textContent=BigInt(res)>0n?usd(BigInt(res),0):'No open positions';$('h-room').textContent=room>0n?usd(room,0)+' margin':'Filled by creator fees';
const n=Number(BigInt(cnt));let open=0;const from=Math.max(0,n-40);const ps=await Promise.all(Array.from({length:n-from},(_,i)=>call(p,'0x99fbab88'+U(from+i))));for(const h of ps)if(words(h)[3]===1n)open++;if(LIVE)$('s-open').textContent=open+(from>0?'+':'');
if(acct)mine();draw()}catch(e){setTimeout(load,4000)}}
const dec8=w=>{let h=w.toString(16).padStart(64,'0').slice(0,16),s='';for(let i=0;i<16;i+=2){const c=parseInt(h.slice(i,i+2),16);if(c)s+=String.fromCharCode(c)}return s};
async function mine(){const p=B.perps,ids=words(await call(p,'0x7df3a07f'+pad(acct))).slice(2);
const all=await Promise.all(ids.map(async id=>{const w=words(await call(p,'0x99fbab88'+U(id)));return{id,market:dec8(w[1]),long:w[2]===1n,open:w[3]===1n,lev:w[4],margin:w[6],entry:Number(w[7])/1e8}}));
pos=all.filter(x=>x.open);for(const x of pos)x.liq=Number(BigInt(await call(p,'0xd88c6910'+U(x.id))))/1e8;$('mine').hidden=!pos.length;rows();
const sh=BigInt(await call(p,'0x70a08231'+pad(acct)));const ex=words(await call(p,'0xbd7edcc2'+pad(acct)));$('h-mine').textContent=(Number(sh)/1e6).toFixed(2)+' kUSD'+(ex[0]>0n?' · '+(Number(ex[0])/1e6).toFixed(2)+' exiting':'');$('red-go').hidden=!(ex[0]>0n&&Date.now()/1e3>=Number(ex[1]))}
function rows(){$('rows').innerHTML=pos.map(x=>{const px=+mids[x.market]||x.entry,size=Number(x.margin)*Number(x.lev)/1e6,pnl=Math.min((x.long?1:-1)*(px-x.entry)/x.entry*size,Number(x.margin)/1e5);
return `<tr><td>${x.market}</td><td class="${x.long?'up':'dn'}">${x.long?'Long':'Short'} ${x.lev}x</td><td>$${size.toLocaleString('en-US',{maximumFractionDigits:0})}</td><td>$${fp(x.entry)}</td><td>$${fp(x.liq)}</td><td class="${pnl>=0?'up':'dn'}">${pnl>=0?'+':''}${pnl.toFixed(2)}</td><td class="r"><button class="btn sm ghost" data-close="${x.id}" data-m="${x.market}">Close</button></td></tr>`}).join('')}
const say=(t,c='',id='msg')=>{const m=$(id);m.textContent=t;m.className='msg '+c};
async function wait(h){for(let i=0;i<60;i++){const r=await rpc('eth_getTransactionReceipt',[h]);if(r)return r.status==='0x1';await new Promise(s=>setTimeout(s,900))}return false}
const send=d=>window.ethereum.request({method:'eth_sendTransaction',params:[{from:acct,...d}]});
const m8=m=>[...m].map(c=>c.charCodeAt(0).toString(16)).join('').padEnd(64,'0');
const signed=async m=>{const r=await fetch((B.api||'')+'/api/price?m='+m).then(r=>r.json());if(!r.sig)throw new Error('Price service is not live yet');return r};
const sigData=sig=>{const s=sig.slice(2);return U(s.length/2)+s.padEnd(Math.ceil(s.length/64)*64,'0')};
async function approve(a,id){const al=BigInt(await call(B.usdc,'0xdd62ed3e'+pad(acct)+pad(B.perps)));if(al<a){say('Step 1 of 2: approve USDC in your wallet.','',id);const h=await send({to:B.usdc,data:'0x095ea7b3'+pad(B.perps)+U(a)});if(!await wait(h))throw new Error('Approval failed')}}
async function connect(){if(!window.ethereum){say('No wallet found. Open this page in a wallet browser or install one.','err');return}
acct=(await window.ethereum.request({method:'eth_requestAccounts'}))[0];const hex='0x'+B.chainId.toString(16);
try{await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]})}catch(e){await window.ethereum.request({method:'wallet_addEthereumChain',params:[{chainId:hex,chainName:'Elysium',nativeCurrency:{name:'HYPE',symbol:'HYPE',decimals:18},rpcUrls:[B.rpc]}]})}
$('bal').textContent='Balance '+usd(BigInt(await call(B.usdc,'0x70a08231'+pad(acct))));draw();mine()}
async function open(){const q=quote();if(room===0n){say('Trading opens the moment the first creator fees land in the house vault. Follow @kiloperps to be first in.','');return}try{$('go').disabled=true;await approve(q.a,'msg');say('Getting a signed price…');const p=await signed(mk);say('Confirm in your wallet. The price is valid for six seconds.');
const h=await send({to:B.perps,data:'0x99054dce'+m8(mk)+U(side==='long'?1:0)+U(q.a)+U(q.lev)+U(p.price)+U(p.ts)+U(224)+sigData(p.sig)});
if(!await wait(h))throw new Error('Order reverted. The price probably expired, try again.');say('Position open.','ok');load()}catch(e){say((e.message||'Cancelled').slice(0,140),'err')}finally{draw()}}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-mk],[data-side],[data-close]');if(!t)return;
if(t.dataset.mk){mk=t.dataset.mk;series=[];candles();tick();return}if(t.dataset.side){side=t.dataset.side;draw();chart();return}
try{t.disabled=true;const p=await signed(t.dataset.m);const h=await send({to:B.perps,data:'0x71570b21'+U(t.dataset.close)+U(p.price)+U(p.ts)+U(128)+sigData(p.sig)});await wait(h);load()}catch(_){t.disabled=false}});
$('lev').addEventListener('input',()=>{draw();chart()});$('amt').addEventListener('input',draw);$('go').addEventListener('click',()=>acct?open():connect());
const vault=async(fn)=>{if(!B.perps){say('The vault opens at launch.','','h-msg');return}if(!acct){await connect();if(!acct)return}try{await fn();load()}catch(e){say((e.message||'Cancelled').slice(0,140),'err','h-msg')}};
$('sup-go').addEventListener('click',()=>vault(async()=>{const a=BigInt(Math.round(parseFloat($('sup').value||'0')*1e6));if(a<=0n)throw new Error('Enter an amount');await approve(a,'h-msg');say('Confirm the supply in your wallet.','','h-msg');if(!await wait(await send({to:B.perps,data:'0x35403023'+U(a)})))throw new Error('Supply reverted');say('Supplied. You now hold kUSD.','ok','h-msg')}));
$('exit-go').addEventListener('click',()=>vault(async()=>{const sh=BigInt(await call(B.perps,'0x70a08231'+pad(acct)));if(sh===0n)throw new Error('You hold no kUSD');if(!await wait(await send({to:B.perps,data:'0x721c6513'+U(sh)})))throw new Error('Request reverted');say('Exit requested. Redeem in one hour.','ok','h-msg')}));
$('red-go').addEventListener('click',()=>vault(async()=>{if(!await wait(await send({to:B.perps,data:'0xbe040fb0'})))throw new Error('Redeem reverted');say('Redeemed.','ok','h-msg')}));
addEventListener('scroll',()=>$('top').classList.toggle('s',scrollY>30),{passive:true});addEventListener('resize',chart);
(()=>{const sel='.blurin',show=()=>{for(const e of document.querySelectorAll(sel+':not(.in)')){const r=e.getBoundingClientRect();if(r.top<innerHeight*.94&&r.bottom>0)e.classList.add('in')}};addEventListener('scroll',show,{passive:true});addEventListener('resize',show);addEventListener('load',show);let n=0;const t=setInterval(()=>{show();if(++n>20)clearInterval(t)},150);show()})();document.querySelectorAll('[data-tabs]').forEach(g=>{const bs=[...g.querySelectorAll('[data-tab]')],ps=[...g.querySelectorAll('[data-pane]')];let i=0,auto=setInterval(()=>show((i+1)%bs.length),5200);const show=n=>{i=n;bs.forEach((b,k)=>b.setAttribute('aria-selected',k===n));ps.forEach((p,k)=>p.classList.toggle('on',k===n))};bs.forEach((b,k)=>b.addEventListener('click',()=>{clearInterval(auto);show(k)}));show(0)});document.querySelectorAll('[data-count]').forEach(el=>{const o=new IntersectionObserver(es=>{if(!es[0].isIntersecting)return;o.disconnect();const to=+el.dataset.count,t0=performance.now();(function f(t){const p=Math.min(1,(t-t0)/1400),e=1-Math.pow(1-p,3);el.textContent=Math.round(to*e).toLocaleString('en-US')+(el.dataset.suf||'');if(p<1)requestAnimationFrame(f)})(t0)});o.observe(el)});
draw();if(HAS('cv'))candles();tick();load();setInterval(tick,1500);if(HAS('cv'))setInterval(candles,60000);setInterval(()=>B.perps&&load(),20000);(function loop(){chart();setTimeout(()=>requestAnimationFrame(loop),120)})()})();

'use strict';
(()=>{
 const settings=document.documentElement.dataset;
 const base=new URL(settings.base,location.href);
 const form=document.getElementById('openForm'),field=document.getElementById('pass'),openBtn=document.getElementById('open'),status=document.getElementById('message');
 const encode=t=>new TextEncoder().encode(t);
 const show=document.getElementById('showPass');
 // A fragment from a superseded invitation is never sent to the server or used to unlock a book.
 if(location.hash.includes('key='))history.replaceState(null,'',location.pathname+location.search);
 show.onclick=()=>{let reveal=field.type==='password';field.type=reveal?'text':'password';show.textContent=reveal?'Hide':'Show';show.setAttribute('aria-pressed',String(reveal));field.focus()};
 async function request(url){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw new Error('fetch');
  return new Uint8Array(await r.arrayBuffer())
 }
 const inflate=async buf=>new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 const unlock=(key,bytes,tag)=>crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:encode(tag),tagLength:128},key,bytes.subarray(12));
 const importKey=bytes=>crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
 let opening=false,pack;
 const book=()=>pack||(pack=request(new URL(settings.book,location.href)).catch(e=>{pack=null;throw e}));
 field.addEventListener('input',()=>{if(!opening)status.textContent='';book().catch(()=>{})});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(opening)return;
  if(!crypto.subtle||!window.DecompressionStream){status.textContent='Open the secure link in an up-to-date version of Safari, Chrome, Edge or Firefox.';return}
  if(!field.value.trim())return;
  opening=true;openBtn.disabled=true;status.textContent='Opening the archive…';
  let msg='The archive could not load. Check your connection and try again.';
  try{
   const raw=await book();
   const input=await crypto.subtle.importKey('raw',encode(field.value.trim()),'PBKDF2',false,['deriveKey']);
   const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:raw.subarray(0,16),iterations:600000,hash:'SHA-256'},input,{name:'AES-GCM',length:256},false,['decrypt']);
   let clear;
   try{clear=await unlock(key,raw.subarray(16),'family-book-2/'+settings.edition)}
   catch{msg='That password didn’t open this edition. Check capitals and hyphens.';field.select();throw new Error('access')}
   const data=await inflate(clear);
   if(data.edition.key!==settings.edition)throw Error('edition');
   const keys=Object.create(null);
   for(const [bucket,b64]of Object.entries(data.keys))keys[bucket]=await importKey(Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0)));
   delete data.keys;
   const resources={
    maps:async()=>inflate(await request(new URL(settings.geo,base))),
    image:async(bucket,name)=>unlock(keys[bucket],await request(new URL('media/'+name+'.bin',base)),'family-images-2/'+bucket),
    pdf:async name=>unlock(keys[settings.edition[0]],await request(new URL('books/'+name,base)),'family-paper-2/'+settings.edition)
   };
   field.value='';field.type='password';document.getElementById('entry').hidden=true;document.getElementById('archive').hidden=false;
   window.startFamilyReader(data,resources);
   document.getElementById('entry').remove();pack=null;
  }catch(err){
   opening=false;status.textContent=msg;openBtn.disabled=false;
   if(err.message!=='access')console.error('Family reader could not open',err.name,err.stack?.split('\n').slice(1,3).join(' '));
   document.getElementById('entry').hidden=false;document.getElementById('archive').hidden=true
  }
 });
 window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
})();

window.startFamilyReader=function(data,resources){
const $=(sel,base=document)=>base.querySelector(sel);
const $$=(sel,base=document)=>[...base.querySelectorAll(sel)];
const {people:P,artifacts:A,sources:S,places:PL,events:EV,chapters:CH,groups:families}=data;
const {edition}=data;
const documents=Object.values(A).filter(a=>!a.hidden);
const findEvent=k=>EV.find(e=>e.id===k), chapterBy=k=>CH.find(c=>c.id===k);
const allPeople=()=>Object.values(P);
const cap=s=>s?' '+s[0].toUpperCase()+s.slice(1):'';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=t=>String(t??'').toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f’.']/g,'');
const tag=n=>String(n).padStart(2,'0');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),unique=x=>[...new Set(x)];
const minor=()=>innerWidth<750;

const el=(n,cl,s)=>`<${n} class="${cl}">${s}</${n}>`;
const view=$('#view'),room=$('#room'),bar=$('#bar'),dock=$('#dock'),side=$('#side'),light=$('#light'),pop=$('#pop'),modal=$('#modal');
const shapes={
 down:'M5 9l7 7 7-7',up:'M5 15l7-7 7 7',right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',plus:'M12 4v16M4 12h16',minus:'M4 12h16',close:'M5 5l14 14M19 5 5 19',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 check:'M4 12.5l5 5 11-12',north:'M6 18 18 6m-11 0h11v11',
 full:'M4 9V5a1 1 0 011-1h4m6 0h4a1 1 0 011 1v4M4 15v4a1 1 0 001 1h4m6 0h4a1 1 0 001-1v-4',
 target:'M4 12a8 8 0 1016 0 8 8 0 10-16 0M12 1v5m0 12v5M1 12h5m12 0h5M11 12h2',
 layers:'M2 7l10-5 10 5-10 5L2 7zm0 5 10 5 10-5M2 17l10 5 10-5',
 fan:'M12 21A9 9 0 003 12a9 9 0 0118 0 9 9 0 01-9 9zm0 0V3m0 18L5.1 6.7M12 21l6.8-14.3M8 14a4 4 0 118 0',
 tree:'M9 4h6v5H9zM2.5 16h6v5h-6zm13 0h6v5h-6zM12 9v3.5M5.5 16v-3.5h13V16',
 people:'M10 11a4 4 0 110-8 4 4 0 110 8zm-7 9v-1c0-6.7 14-6.7 14 0v1m0-16a3.3 3.3 0 010 6.3m1.5 4c2.5.7 3.2 2 3.2 4V20',
 link:'M9 15l6-6m-4-2 2-2a4.24 4.24 0 016 6l-2 2m-4 4-2 2a4.24 4.24 0 01-6-6l2-2',
 map:'M2.5 5l6.3-2.5 6.4 2.5 6.3-2.5V19l-6.3 2.5L8.8 19l-6.3 2.5zm6.3-2.5V19m6.4-14v16.5',
 clock:'M3 12a9 9 0 1018 0 9 9 0 10-18 0Zm9-5v5l3 2',calendar:'M4 5h16a1 1 0 011 1v13a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zm3-3v5m10-5v5M3 10h18',
 arrow:'M4 12h16M13 5l7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',more:'M4 12h.1m7.9 0h.1m7.9 0h.1',
 info:'M3 12a9 9 0 1018 0 9 9 0 10-18 0Zm8.2-1h1v5.6M11 16.6h2.5M12 7.2V8',
 downfile:'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4',import:'M12 3v12m-5-7 5-5 5 5M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4',
 compare:'M3 5h7v15H3zM14 5h7v15h-7z',photo:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M14 9a1.5 1.5 0 103 0 1.5 1.5 0 10-3 0',
 book:'M12 6c-2.5-3-7-3-10-2v15c5-1.5 8-.5 10 2 2-2.5 5-3.5 10-2V4c-3-1-7.5-1-10 2zm0 0v15',
 file:'M5 2.5h9l5 5v14H5zm9 0v5h5m-11 5h8m-8 4h7',edit:'M4 15 16.2 2.8l5 5L9 20l-6 1zm10-10 5 5',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.02M3 12h.02M3 19h.02',
 pin:'M19.5 10c0 5.2-7.5 12-7.5 12s-7.5-6.8-7.5-12a7.5 7.5 0 1115 0zM9.5 10a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0',
 filter:'M4 6h7m4 0h5M4 18h12m4 0h0M4 12h2m4 0h10M11 4v4M6 10v4M16 16v4',
 erase:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14m-8 3v8m4-8v8',
 reset:'M4 5v6h6M4.3 10A8 8 0 1110 20'
};
function ic(name,size=16){return `<svg class="ic" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='more'?3.5:1.58}" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]||''}"/></svg>`}
function btn(action,text,cl='',title='',extra=''){return `<button type="button" data-do="${esc(action)}" class="${cl}" ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''} ${extra}>${text}</button>`}
function circle(action,icon,title,cl=''){return btn(action,ic(icon,17),'circle '+cl,title)}
function pill(name,icon,t,dropdown=true){return btn(name,(icon?ic(icon,15):'')+`<span>${esc(t)}</span>`+(dropdown?ic('down',12):''),'tool',t)}
function entry(act,icon,label,selected=false){return btn(act,ic(icon,15)+esc(label)+(selected?' <span class="push">'+ic('check',13)+'</span>':''),selected?'picked':'')}
function seg(what,opts,current){return `<div class="seg">${opts.map(([id,t])=>btn(what+':'+id,esc(t),id===current?'on':'','',`aria-pressed="${id===current}"`)).join('')}</div>`}
function zoom(n,type='zoom'){return `<div class="tool zoom">${btn(type+':-',ic('minus',14),'','Zoom out')+btn(type+':fit',Math.round(100*n)+'%','','Reset view')+btn(type+':+',ic('plus',14),'','Zoom in')}</div>`}
const safeURL=x=>/^https?:\/\/\S+/i.test(x||'')?x:'';
function link(href,label,cl=''){const u=safeURL(href);return u?`<a class="${cl}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${ic('north',13)}</a>`:''}

;
const pictures=data.media;
const eventsBy=new Map(EV.map(e=>[e.id,e])),chaptersBy=new Map(CH.map(c=>[c.id,c]));
const getA=k=>A[k],getP=k=>P[k],allP=Object.values(P);
const modes={fan:'Fan chart',pedigree:'Pedigree',people:'People'};
const views=['tree','artifacts','timeline','places','summary'],names={tree:'Tree',artifacts:'Artifacts',timeline:'Timeline',places:'Places',summary:'Summary'};
const sideNames={both:'Both sides',gardner:'Gardner',murphy:'Murphy'};
const allPeriods=[['all','All years',0,3000],['1800','Before 1900',0,1899],['1900','1900–1929',1900,1929],['1930','1930–1939',1930,1939],['1940','1940–1949',1940,1949],['1950','1950–1979',1950,1979],['1980','1980 onward',1980,3000]];
const app={view:'tree',branch:edition.key,focus:'',roots:edition.roots.slice(),chart:'fan',gens:5,zoom:1,tx:0,ty:0,collapsed:new Set(),region:'chi',mc:null,mz:1,epoch:'all',stories:'story',person:'',kind:'all',gallery:'cards',sort:'family',q:'',chapter:'',panel:'',lastFocus:null};
const period=()=>allPeriods.find(q=>q[0]===app.epoch)||allPeriods[0];
const inTime=e=>!e.year&&app.epoch==='all'||e.year>=period()[2]&&e.year<=period()[3];
const onSide=e=>!!e&&(app.branch==='both'||e.branch==='both'||e.branch===app.branch);
const followSide=e=>{if(!onSide(e)&&edition.key==='both'){app.branch=e.branch;app.person='';app.kind='all';app.q='';return true}return false};
const byName=(p,q)=>(p.surname||p.name).localeCompare(q.surname||q.name)||p.name.localeCompare(q.name);
const display=p=>p.name;
const personName=p=>p.short||p.name;
const yearLabel=p=>(p.span||'').replace('b. ','');
const initials=p=>p.name.split(/\s+/).filter(x=>x&&x!=='.').slice(0,1).map(x=>x[0]).join('')+(p.surname?.[0]||'');
const groupLabel=()=>app.branch==='both'?edition.title:'The '+sideNames[app.branch]+' Family';
function notify(s){let t=$('#toast');clearTimeout(t.t);t.hidden=false;t.textContent=s;t.t=setTimeout(()=>t.hidden=true,3500)}
function saveFile(b,name){const u=URL.createObjectURL(b),a=document.createElement('a');a.download=name;a.href=u;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}
function safeName(t){return t.normalize('NFKD').replace(/['’]/g,'').replace(/[^a-z0-9_]+/gi,'-').replace(/^-|-$/g,'').slice(0,90)}
const collectionName=safeName(edition.title);
const unavailable='<span class="noimg">Image unavailable</span>';
// Only visible pictures are transferred. Cache decrypted blocks briefly and share a thumbnail request among neighbors.
const blocks=new Map(),pending=new Map(),queue=[];
let active=0,stored=0;
async function drain(){
 while(queue.length&&active<6){
  const q=queue.shift();
  if(!q.priority&&!q.nodes.some(n=>n.isConnected)){pending.delete(q.name);q.resolve(null);continue}
  active++;
  resources.image(q.bucket,q.name).then(bytes=>{
   blocks.set(q.name,bytes);stored+=bytes.byteLength;
   while(stored>24*1024*1024&&blocks.size>1){const [id,z]=blocks.entries().next().value;blocks.delete(id);stored-=z.byteLength}
   q.resolve(bytes)
  },q.reject).finally(()=>{pending.delete(q.name);active--;drain()})
 }
}
function block(bucket,name,node,priority=false){
 const hit=blocks.get(name);if(hit){blocks.delete(name);blocks.set(name,hit);return Promise.resolve(hit)}
 const task=pending.get(name);if(task){if(node)task.nodes.push(node);if(priority)task.priority=true;return task.promise}
 const q={bucket,name,nodes:node?[node]:[],priority};q.promise=new Promise((res,rej)=>{q.resolve=res;q.reject=rej});
 pending.set(name,q);priority?queue.unshift(q):queue.push(q);drain();return q.promise
}
async function pictureBlob(k,v,node,priority=false){
 const m=pictures[k];if(!m)return;
 const [bucket,name,off,size]=m[v]||m.large;
 const u=await block(bucket,name,node,priority);
 if(!u)return null;
 return new Blob([u.slice(off,off+size)],{type:'image/webp'})
}
const urls=new WeakMap();
function releaseImage(n){const old=urls.get(n);if(old){URL.revokeObjectURL(old);urls.delete(n)}}
async function showPicture(n){
 if(!n.isConnected||n.dataset.req)return;
 const {pic:k,v}=n.dataset;if(!pictures[k])return;
 n.dataset.req='requested';
 try{
  const blob=await pictureBlob(k,v,n,v!=='small');
  if(!n.isConnected||!blob)return;
  releaseImage(n);
  let u=URL.createObjectURL(blob);urls.set(n,u);n.onload=()=>{n.classList.add('loaded');releaseImage(n)};
  n.onerror=()=>{n.classList.add('broken');releaseImage(n)};
  n.src=u
 }catch{delete n.dataset.req;if(n.isConnected){n.classList.add('broken');n.alt='Image unavailable. Open to retry.'}}
}
const seeImages=new IntersectionObserver(es=>{for(let e of es)if(e.isIntersecting){seeImages.unobserve(e.target);showPicture(e.target)}},{rootMargin:'260px 20px'});
function visitPics(node,add){
 if(node.nodeType!==1)return;
 const list=node.matches('img[data-pic]')?[node]:node.querySelectorAll('img[data-pic]');
 for(const n of list){
  if(add){if(n.dataset.instant)showPicture(n);else seeImages.observe(n)}
  else{seeImages.unobserve(n);releaseImage(n)}
 }
}
new MutationObserver(changes=>{for(let c of changes){c.removedNodes.forEach(n=>visitPics(n,false));c.addedNodes.forEach(n=>visitPics(n,true))}}).observe($('#archive'),{childList:true,subtree:true});
function pic(k,v='small',alt='',cl='',urgent=false){
 const im=pictures[k];if(!im)return '';
 const spec=im[v]||im.large;
 return `<img data-pic="${esc(k)}" data-v="${esc(v)}" ${urgent?'data-instant="1"':''} decoding="async" draggable="false" alt="${esc(alt)}" class="${cl}" width="${spec[4]}" height="${spec[5]}">`
}
function seal(p,cl=''){
 return `<span class="seal ${cl}">${p.portrait?pic(p.portrait,'small'):esc(initials(p))}</span>`
}
function personRow(key,extra='',mode='person'){
 const p=P[key];if(!p)return '';
 return btn(mode+':'+key,seal(p)+`<span class="inrow"><span>${esc(display(p))}</span><small>${esc(extra||[p.rel,p.span].filter(Boolean).join(' · '))}</small></span>`+ic('right',15),'personrow')
}
function peopleIn(ids){
 return `<div class="personChips">${ids.filter(k=>P[k]).map(k=>btn('person:'+k,seal(P[k])+esc(personName(P[k])),'personchip')).join('')}</div>`
}
function smallLink(a,s,icon='right'){return btn(a,esc(s)+ic(icon,15),'textlink')}
function popAt(el,s){pop.innerHTML=s;pop.hidden=false;pop.owner=el;
 const b=el.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
 pop.style.left=clamp(b.left,8,innerWidth-w-8)+'px';pop.style.top=clamp(b.bottom+h+10>innerHeight&&b.top>innerHeight*.5?b.top-h-10:b.bottom+9,8,innerHeight-h-8)+'px';
 $('button',pop)?.focus({preventScroll:true})
}
function hidePop(ret=false){if(ret&&pop.owner?.isConnected)pop.owner.focus({preventScroll:true});pop.hidden=true;pop.innerHTML='';pop.owner=null}
function syncLayer(){room.inert=!light.hidden||!modal.hidden||(!side.hidden&&innerWidth<880);side.inert=!light.hidden||!modal.hidden;light.inert=!modal.hidden}
function dialog(title,content,cls=''){
 hidePop();if(modal.hidden)modal.back=document.activeElement;
 modal.hidden=false;modal.innerHTML=`<div class="dialog ${cls}"><div class="dhead"><h2 id="dialogTitle">${esc(title)}</h2>${circle('exitDlg','close','Close')}</div>${content}</div>`;
 syncLayer();($('input',modal)||$('button',modal))?.focus({preventScroll:true})
}
function closeModal(ret=false){if(modal.hidden)return;modal.hidden=true;modal.innerHTML='';syncLayer();if(ret&&modal.back?.isConnected)modal.back.focus({preventScroll:true})}
let pages=[];
function closeSide(ret=false){if(side.hidden)return;side.hidden=true;side.innerHTML='';pages=[];document.body.classList.remove('withside');syncLayer();if(ret&&side.back?.isConnected)side.back.focus({preventScroll:true})}
function showSide(type,k,content,replace=false){
 closeModal();hidePop();
 if(side.hidden)side.back=document.activeElement;
 const current=pages.at(-1);
 if(current)current.scroll=side.scrollTop;
 if(replace||current?.key===type+k)pages.pop();
 pages.push({key:type+k,content,scroll:0,kind:type,id:k});if(pages.length>28)pages.shift();
 showPage()
}
function showPage(){
 const page=pages.at(-1);if(!page)return closeSide(true);
 document.body.classList.add('withside');side.hidden=false;
 side.innerHTML=`<div class="sbar">${pages.length>1?btn('backside',ic('back')+' Back'):''}<span class="push"></span>${circle('closeSide','close','Close details')}</div><div class="sbody">${page.content}</div>`;
 syncLayer();side.focus({preventScroll:true});side.scrollTop=page.scroll
}
function chapterEntry(c,chapter='chapter'){
 return btn(chapter+':'+c.id,`<span class="datestamp">${c.year}</span><span>${esc(c.title)}<small>${esc(c.place)}</small></span>${ic('right',15)}`,'rowline')
}
function artStrip(keys){
 return `<div class="filmstrip">${keys.filter(k=>A[k]).map(k=>btn('art:'+k,pic(k,'small',A[k].name)+`<span>${esc(A[k].name)}</span>`,'mini',A[k].name)).join('')}</div>`
}
function linkedSources(ids,open=false){
 const rows=unique(ids).filter(k=>S[k]);if(!rows.length)return '';
 return `<details class="sources" ${open?'open':''}><summary>${ic('book',16)} ${rows.length} source${rows.length===1?'':'s'} ${ic('down',14)}</summary>${rows.map(k=>btn('src:'+k,`<span>${esc(S[k].title)}<small>${esc(S[k].archive)}</small></span>${ic('right',15)}`,'rowline')).join('')}</details>`
}
function showSources(keys){
 const sources=keys.filter(k=>S[k]);if(!sources.length)return;
 const body=sources.map(k=>{
  const v=S[k],ims=documents.filter(a=>a.sources.includes(k)).map(a=>a.id);
  return `<section class="refcard"><div class="eyeline">${esc(v.level||'Source')}</div><h2>${esc(v.title)}</h2><p class="intro">${esc(v.archive)}</p><p>${esc(v.locator)}</p>${link(v.url,'Visit original source','actionLink')}${ims.length?artStrip(ims.slice(0,8)):''}</section>`
 }).join('');showSide('source',sources.join(','),body)
}
function eventLine(x){
 return btn('event:'+x.id,`<span>${esc(x.title)}<small>${esc(x.date)}</small></span>${ic('right',14)}`,'rowline')
}
function drawEvent(id){
 const e=eventsBy.get(id);if(!e)return;
 showSide('event',id,`<div class="eyeline">${esc(e.date)}</div><h2>${esc(e.title)}</h2><p class="leadpara">${esc(e.text)}</p>${peopleIn(e.people)}${artStrip(e.art)}${e.places.map(k=>btn('place:'+k,ic('pin')+esc(PL[k].name),'placeLink')).join('')}${linkedSources(e.sources)}`)
}
function drawPlace(k){
 const p=PL[k];if(!p)return;
 const rows=EV.filter(e=>e.places.includes(k)&&onSide(e)&&(app.view!=='places'||inTime(e)));
 const keys=unique([...documents.filter(a=>a.places.includes(k)&&onSide(a)).map(a=>a.id),...rows.flatMap(x=>x.art)]);
 showSide('place',k,`<div class="eyeline">${esc(p.sub)}</div><h2>${esc(p.name)}</h2><p class="leadpara">${esc(p.summary)}</p>${app.view!=='places'?btn('locate:'+k,ic('pin')+'Show on map','mainAction'):''}${artStrip(keys.slice(0,12))}${rows.length?'<h3>Here in the timeline</h3>'+rows.map(eventLine).join(''):''}${linkedSources(p.sources)}`)
}
function localNote(k){try{return localStorage.getItem('familynote:'+edition.key+':'+k)||''}catch{return ''}}
function profile(k,tab='story',replace=false){
 const p=P[k];if(!p)return;
 const links=[['parentsIds','Parents'],['spouses','Spouse'],['siblingIds','Siblings'],['childrenIds','Children']];
 const leadkin=unique([...(p.leadParents||[]),p.leadFor].filter(Boolean));
 const leadtext=leadkin.length?'<h3>Tree leads</h3>'+leadkin.map(id=>personRow(id)).join(''):'';
 const related=links.map(([field,t])=>p[field].length?`<h3>${t==='Spouse'&&p[field].length>1?'Spouses':t}</h3>${p[field].map(id=>personRow(id)).join('')}`:'').join('')+leadtext;
 let sections='',list=CH.filter(c=>c.people.includes(k)),arts=familyOrder(p.art.map(getA));
 const info=[['birth','Born'],['bplace','Birthplace'],['death','Died'],['occupation','Work'],['service','Service'],['marriage','Marriage'],['residence','Home'],['burial','Burial']];
 if(tab==='story'){
  sections=`<div class="leadpara">${esc(p.story)}</div>`+(k===data.journey?.person?journalButton():'')+
   (arts.length?`<div class="sectionhead"><h3>Artifacts</h3>${smallLink('personArts:'+k,'See all '+arts.length)}</div>${artStrip(arts.slice(0,6).map(a=>a.id))}`:'')+
   `<dl class="facts">${info.filter(([s])=>p[s]).map(([s,t])=>`<div><dt>${t}</dt><dd>${esc(p[s])}</dd></div>`).join('')}</dl>`+
   (list.length?`<h3>In the book</h3>${list.map(c=>chapterEntry(c)).join('')}`:'')+
   (p.events.length?`<h3>Timeline</h3>${p.events.map(id=>eventLine(eventsBy.get(id))).join('')}`:'')+
   `<div class="sectionhead"><h3>Family</h3>${smallLink('tab:'+k+':family','View family')}</div>${related}${linkedSources(p.sources)}`;
 }else if(tab==='family')sections=related||'<p>No further family entries in this edition.</p>';
 else if(tab==='sources')sections=linkedSources(p.sources,true)||'<p>Family register.</p>';
 else sections=`<label for="memo" class="intro">Private note on this device</label><textarea id="memo" rows="8" maxlength="10000" placeholder="A detail to keep with this person…">${esc(localNote(k))}</textarea>${btn('memo:'+k,'Save note','mainAction')}<p class="intro">Notes stay in this browser. Other visitors cannot see them.</p>`;
 const body=`<div class="profileTop">${p.portrait?btn('art:'+p.portrait,seal(p,'portrait'),'','Open portrait'):seal(p,'portrait')}<div><h2>${esc(p.name)}</h2><div class="intro">${esc([p.rel,p.span].filter(Boolean).join(' · '))}</div>${p.lead?'<div class="prob">Research lead</div>':p.probable?'<div class="prob">Probable family link</div>':''}</div></div>
 <div class="profileActions">${btn('showTree:'+k,ic('tree')+'Show in tree','mainAction')}${arts.length?btn('personArts:'+k,ic('photo')+'Artifacts ('+arts.length+')','neutral'):''}</div>
 ${seg('tab:'+k,[['story','Story'],['family','Family'],['sources','Sources'],['notes','Notes']],tab)}${sections}`;
 showSide('person',k,body,replace)
}

;
let startCenter=[0,0],treeFrame=0;
const TAU=2*Math.PI,polar=(r,a)=>[r*Math.cos(a),r*Math.sin(a)];
const tr=(x,y)=>'translate('+x+' '+y+')';
function arcPath(r,R,a,b){
 const s=polar(r,a),t=polar(R,a),u=polar(R,b),v=polar(r,b),big=b-a>Math.PI?1:0;
 return `M${s}L${t}A${R} ${R} 0 ${big} 1 ${u}L${v}A${r} ${r} 0 ${big} 0 ${s}Z`
}
function treeAction(p){return `tabindex="0" focusable="true" role="button" data-do="person:${p.id}" data-person="${p.id}" aria-label="${esc(display(p))}, ${esc(p.rel)}, ${esc(p.span)}"`}

function treeFil(n,g){
 const q=(n-2**g)/(2**g),idx=q<.25?0:q<.5?1:q<.75?2:3;
 return (g===1?['#d7c9b6','#d7c9b6','#bad5bc','#bad5bc']:g===2?['#ddd0be','#e2d7c9','#c2d9be','#c7dfcc']:g===3?['#e8e1d5','#e9dfd1','#d2e4cb','#d5e6d8']:g===4?['#efeae0','#efe8da','#dfead8','#e0ece0']:['#ede9df','#f0eae0','#eaf0e1','#e8efe5'])[idx];
}
const mCtx=document.createElement('canvas').getContext('2d');
function textLen(t,size,f='Reader'){mCtx.font=size+'px '+f;return mCtx.measureText(t).width}
function makeStem(p,xx,yy,rot,fs,maxw,maxh,root=false){
 let parts=[chartLabel(p)],span=p.span.replace('Dates unknown','').replace('b. ','');
 let tt=textLen(parts[0],fs);
 if(tt>maxw&&maxh>fs*3.08){
  const words=parts[0].split(' ');
  if(words.length>1){const surname=words.pop();parts=[words.join(' '),surname]}
  tt=Math.max(...parts.map(v=>textLen(v,fs)))
 }
 fs=Math.min(fs,fs*maxw/Math.max(tt,1));
 const df=Math.min(fs*.71,14.6),showSpan=!!span&&maxh>fs*parts.length+df+2&&textLen(span,df,'Labels')<maxw;
 const start=(parts.length===2?-fs*.54:0)-((showSpan?df*.68:0));
 const name=parts.map((w,i)=>`<text class="famtext" y="${start+fs*.27+fs*1.04*i}" font-size="${fs}">${esc(w)}</text>`).join('');
 return `<g class="stem" transform="${tr(xx,yy)} rotate(${rot})">${name}${showSpan?`<text y="${start+fs*.36+fs*1.04*(parts.length-1)+df*1.28}" class="treedates" font-size="${df}">${esc(span)}</text>`:''}</g>`
}
function fanTree(w,h){
 const isPort=w/h<.99,generations=app.gens,extent=generations-1,ang=isPort?2*Math.PI:Math.PI;
 const spaceTop=minor()&&h>510?103:78,spaceBottom=minor()&&h>510?144:78;
 let r=isPort?Math.min(w*.46,(h-spaceTop-spaceBottom)*.5):Math.min(w*.455,(h-spaceTop-spaceBottom)*.93);
 const cx=w/2,cy=isPort?spaceTop+(h-spaceTop-spaceBottom)*.5:(h+spaceTop-spaceBottom*1.22+r)*.5;
 let k=isPort?1.04:1;
 r*=k;
 const scale=r/570,hub=extent<=2?r*.24:extent==3?r*.18:extent==4?r*.157:r*.143;
 const ring=[hub],units=Array.from({length:extent},(_,i)=>[1.08,1.04,1.04,.94,.89,.8,.75,.75,.75][i]||.72);
 let total=units.reduce((n,x)=>n+x,0);
 for(const u of units)ring.push(ring.at(-1)+(r-hub)*u/total);
 startCenter=[cx,cy];
 let elems='',labels='';const slots=[];
 let init=isPort?Math.PI/2:Math.PI;
 for(let d=1;d<=extent;d++){
  const count=2**d,step=ang/count,start=ring[d-1],end=ring[d],rr=(start+end)*.5;
  for(let j=0;j<count;j++){
   const n=count+j,p=chartPerson(n),a=init+step*j,b=a+step,m=(a+b)/2,[x,y]=polar(rr,m);
   let path=arcPath(start,end,a,b);
   const pn=chartPerson(Math.floor(n/2));
   if(!p){
    if(pn){
     const leafFill=n%2?'#f2eee7':'#f0ece3';
     const t=start+(end-start)*.43;
     const [lx,ly]=polar(t,m);
     const opaque=(n/2**d>1.5)?'#e6eee4':leafFill;
     elems+=`<g class="emptyBranch" data-do="person:${pn.id}" data-person="${pn.id}" data-missing="${n%2?'Mother':'Father'} of ${esc(pn.name)}" role="button" tabindex="0" aria-label="${n%2?'Mother':'Father'} of ${esc(pn.name)}, open line"><path class="twig" d="${path}" fill="${opaque}"/><g transform="${tr(lx,ly)}"><circle r="${2.5*scale}" stroke="#818475" stroke-width="1" fill="none"/></g></g>`
    } else {elems+=`<path class="twig blank" fill="none" d="${path}"/>`}
    continue
   }
   const fs=Math.max(11,(d===1?25:d===2?23:d===3?20:d===4?17.8:14)*scale*(extent===2?1.05:1));
   let rot=0,maxw,maxh;
   if(d<=2&&!isPort){
    const alpha=Math.abs(Math.cos(m)),beta=Math.abs(Math.sin(m)),rad=end-start,across=2*rr*Math.tan(step/2);
    maxw=Math.min((rad*.88-fs*1.4*beta)/Math.max(.1,alpha),(across*.86-fs*1.2*alpha)/Math.max(.1,beta));
    maxw=Math.max(rad*.8,maxw);
    maxh=Math.min(rad,across)*.88
   }else{
    const radial=d>=4||isPort;
    rot=m*180/Math.PI+(radial?0:90);while(rot>90)rot-=180;while(rot< -90)rot+=180;
    maxw=radial?(end-start)*.87:rr*step*.865;
    maxh=radial?rr*step*.85:(end-start)*.87;
   }
   const label=makeStem(p,x,y,rot,fs,maxw,maxh);
   elems+=`<g class="treePerson${branchState(p)}${app.focus===p.id?' selected':''}" ${treeAction(p)} data-x="${x}" data-y="${y}"><path class="twig" d="${path}" fill="${treeFil(n,d)}"/>${label}</g>`
  }
 }
 let focus=chartPerson(1),rootfs=Math.min(27,hub*.276);
 if(!focus)elems+=`<g class="union" aria-hidden="true"><text y="${isPort?hub*.23:-hub*.165}" font-size="${hub*.77}" text-anchor="middle">&amp;</text></g>`;
 else elems+=`<g ${treeAction(focus)} class="treePerson hub" data-x="0" data-y="${isPort?0:-hub*.36}">${isPort?`<circle class="twig" r="${hub-1}" fill="#fbfaf5"/>`:`<path class="twig" fill="#fbfaf5" d="M${-hub} 0A${hub} ${hub} 0 0 1 ${hub} 0 Z"/>`}${makeStem(focus,0,isPort?0:-hub*.386,0,rootfs,hub*1.58,hub*.8,true)}</g>`;
 if(!isPort){
  for(let s of [-1,1]){
   const baseW=(r+hub)/2;
   const name=esc(chartPerson(s===-1?2:3)?.surname||'');
   labels+=`<text class="branchlabel" x="${s*baseW}" y="${Math.max(18,22*scale)}" text-anchor="middle" font-size="${Math.min(17,Math.max(13.5,scale*15))}">${name}</text>`
  }
 }
 return `<g id="treeWorld">${elems+labels}</g>`
}
function pedigree(w,h){
 let slots=[],maxcols=1;
 function visit(n,d){
  const p=chartPerson(n);if(!p)return null;
  const pars=app.collapsed.has(p.id)||d+1>=app.gens-Number(pairRoot())?[]:[visit(2*n,d+1),visit(2*n+1,d+1)].filter(Boolean);
  const y=pars.length?(pars[0].y+pars.at(-1).y)/2:slots.filter(v=>!v.pars.length).length;
  let row={p,pars,x:d,y};slots.push(row);maxcols=Math.max(maxcols,d+1);return row
 }
 if(pairRoot()){visit(2,0);visit(3,0)}else visit(1,0);
 const rows=1+Math.max(...slots.map(v=>v.y)),cw=204,ch=70,xstep=253,ystep=89;
 const width=(maxcols-1)*xstep+cw+25,height=(rows-1)*ystep+ch;
 const scale=Math.min(1.17,Math.max(minor()?.68:.45,Math.min((w-70)/width,(h-(minor()?245:153))/height)));
 const sx=v=>v.x*xstep*scale,sy=v=>(v.y-(rows-1)/2)*ystep*scale;
 startCenter=[minor()?Math.max(cw/2*scale+22,(w-(width-cw)*scale)/2):(w-(width-cw)*scale)/2,(h-(minor()?65:0))/2];
 let links='',leaves='';
 for(let v of slots){
  const x=sx(v),y=sy(v),p=v.p;
  for(const parent of v.pars){
   const X=sx(parent),Y=sy(parent),a=x+cw*scale/2,b=X-cw*scale/2;
   links+=`<path class="connector${branchState(parent.p)}" d="M${a} ${y}C${a+33*scale} ${y} ${b-33*scale} ${Y} ${b} ${Y}"/>`;
  }
  leaves+=`<g transform="${tr(x,y)} scale(${scale})"><g ${treeAction(p)} class="treePerson${branchState(p)}${p.id===app.focus?' selected':''}" data-x="${x}" data-y="${y}"><rect class="twig cardrect" x="${-cw/2}" y="${-ch/2}" width="${cw}" height="${ch}" rx="13" fill="${v.x?treeFil(stemNumber(p),v.x):'#fffefa'}"/>${makeStem(p,0,0,0,19,183,60)}</g>`;
  if((chartPerson(2*stemNumber(p))||chartPerson(2*stemNumber(p)+1))&&v.x+1<app.gens-Number(pairRoot()))leaves+=`<g role="button" class="fold" aria-label="${v.pars.length?'Collapse':'Expand'} parents of ${esc(p.name)}" tabindex="0" transform="translate(102 0)" data-do="fold:${p.id}"><circle r="10" fill="#fffffb" stroke="#d3d3cb"/><path d="M-4 0h8${v.pars.length?'':'M0 -4v8'}" stroke="#53554e" stroke-width="1.5"/></g>`;
  leaves+='</g>'
 }
 return `<g id="treeWorld">${links+leaves}</g>`
}
function setTree(){
 const g=$('#treeWorld');if(!g)return;
 g.setAttribute('transform',tr(startCenter[0]+app.tx,startCenter[1]+app.ty)+' scale('+app.zoom+')');
}
function treeZoom(value,x=view.clientWidth/2,y=view.clientHeight/2){
 const z=clamp(value,.32,5.5),f=z/app.zoom;
 app.tx=(x-startCenter[0])*(1-f)+app.tx*f;app.ty=(y-startCenter[1])*(1-f)+app.ty*f;app.zoom=z;setTree();
}
function updatePercent(){const b=$('#controls [data-do="zoom:fit"]');if(b)b.textContent=Math.round(getZoom()*100)+'%'}
let blockUntil=0;
function gesture(node,pan,z){
 const pts=new Map();let moved=0,last;
 const d=()=>{const [a,b]=[...pts.values()];return b?[Math.hypot(b.x-a.x,b.y-a.y),(b.x+a.x)/2,(b.y+a.y)/2]:[0,a?.x,a?.y]};
 node.addEventListener('wheel',e=>{e.preventDefault();const box=node.getBoundingClientRect();z(Math.exp(-clamp(e.deltaY,-160,160)*(e.ctrlKey?.009:.00185)),e.clientX-box.left,e.clientY-box.top)},{passive:false});
 node.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;if(!pts.size)moved=0;
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});last=d()
 });
 node.addEventListener('pointermove',e=>{
  if(!pts.has(e.pointerId))return;
  const r=node.getBoundingClientRect();
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});const now=d(),dx=now[1]-last[1],dy=now[2]-last[2];moved+=Math.abs(dx)+Math.abs(dy);
  if(moved>4||pts.size>1){
   try{node.setPointerCapture(e.pointerId)}catch{}
   node.classList.add('drag');pan(dx,dy);if(now[0]&&last[0])z(now[0]/last[0],now[1]-r.left,now[2]-r.top);blockUntil=Date.now()+160;
  }
  last=now
 });
 function up(e){if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);last=d();if(!pts.size)node.classList.remove('drag')}
 ['pointerup','pointercancel','lostpointercapture','pointerleave'].forEach(evt=>node.addEventListener(evt,up))
}



;
const merc=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))*180/Math.PI;
const mapLon=x=>app.region==="pacific"&&x<0?x+360:x;
const projected=o=>[mapLon(o.lon),merc(o.lat)];
const REG={
 pacific:{box:[114,-30,295,47],bg:'#dfe9ec',sub:'Wartime Pacific · 1944–46',limit:21},
 us:{box:[-125,24,-69,49],bg:'#dfe9ec',sub:'United States',limit:14},
 chi:{box:[-87.964,41.632,-87.487,41.96],bg:'#faf9f4',sub:'Cook County',limit:30},
 il:{box:[-90.03,40.49,-86.22,42.31],bg:'#faf9f4',sub:'Illinois',limit:12},
 ie:{box:[-11,50.6,-1.38,57.8],bg:'#dfe9ec',sub:'Ireland and Scotland',limit:15},
 trl:{box:[-9.79,52.205,-9.624,52.325],bg:'#faf9f4',sub:'Kerry townlands',limit:18},
 de:{box:[5.35,47.45,14.21,54.4],bg:'#dfe9ec',sub:'Germany & Luxembourg',limit:32},
 ind:{box:[-87.44,38.17,-84.95,40.26],bg:'#faf9f4',sub:'South-central Indiana',limit:21},
 ocean:{box:[-126,24,16.2,60.8],bg:'#dfe9ec',sub:'The Atlantic',limit:64}
};
const labels={
 pacific:[['N O R T H   P A C I F I C',201,34],['S O U T H   P A C I F I C',212,-5],['UNITED STATES',255,37],['Mexico',258,23],['Japan',137.3,37],['Philippines',123,14],['HAWAII',202,18]],
 de:[['Hamburg',9.99,53.55],['Hanover',9.73,52.37],['Berlin',13.405,52.52],['Kassel',9.48,51.313],['Leipzig',12.37,51.34],['Bamberg',10.89,49.89],['Nuremberg',11.08,49.45],['G E R M A N Y',10.2,51.01],['Dresden',13.74,51.05],['Würzburg',9.93,49.79],['U P P E R   F R A N C O N I A',11.38,50.14],['Hollfeld',11.29,49.94],['Plankenfels',11.34,49.885],['Kulmbach',11.46,50.1]],
 ind:[['Indianapolis',-86.158,39.777],['Columbus',-85.92,39.2],['Brownstown',-86.04,38.88],['Bloomington',-86.53,39.165],['Bedford',-86.49,38.861],['Jeffersonville',-85.73,38.277],['Louisville',-85.76,38.25],['Terre Haute',-87.41,39.47],['Vincennes',-87.53,38.67],['I N D I A N A',-86.9,39.35],['French Lick',-86.62,38.55],['Madison',-85.38,38.74]],
 us:[['M O N T A N A',-110.2,47],['O R E G O N',-120.44,44],['C A L I F O R N I A',-120.7,36.7],['A R I Z O N A',-111.3,34],['S A N T A   F E',-106,35.6],['T E X A S',-100.3,32.3],['D E N V E R',-105,39.7],['S T.  L O U I S',-90.2,38.6],['K A N S A S',-98.34,38.4],['O N T A R I O',-81.5,47.7],['O H I O',-82.7,40],['P E N N S Y L V A N I A',-78.8,41.2],['N E W   Y O R K',-75.8,43.5],['L A K E   S U P E R I O R',-87.51,47.5],['N E V A D A',-116.9,39.29],['Memphis',-90.04,35.14],['Indianapolis',-86.16,39.77],['Cleveland',-81.7,41.5],['Detroit',-83.05,42.33],['Philadelphia',-75.16,39.95],['Pittsburgh',-79.99,40.44],['Los Angeles',-118.24,34.05],['Kansas City',-94.58,39.1],['Ottawa',-88.84,41.35],['Springfield',-89.65,39.8],['Louisville',-85.76,38.25],['P A C I F I C',-122.9,32.3],['A T L A N T I C',-71.46,35.9]],
 chi:[['L A K E   M I C H I G A N',-87.526,41.846],['Austin',-87.762,41.893],['Oak Park',-87.788,41.888],['Berwyn',-87.792,41.844],['Hyde Park',-87.595,41.792],['Englewood',-87.6425,41.777],['Midway',-87.748,41.788],['SOUTH SHORE',-87.569,41.756],['AUBURN GRESHAM',-87.658,41.744],['Beverly',-87.674,41.718],['Pullman',-87.606,41.708],['Roseland',-87.621,41.694],['Blue Island',-87.679,41.656],['Evergreen Park',-87.702,41.723],['Lincoln Park',-87.652,41.92],['Cicero',-87.756,41.844],['Brookfield',-87.848,41.824],['La Grange',-87.87,41.814],['Maywood',-87.842,41.878],['Burbank',-87.776,41.744],['Summit',-87.81,41.788],['Melrose Park',-87.857,41.901],['Hinsdale',-87.926,41.8],['W I L L O W   S P R I N G S',-87.869,41.735],['Chicago Ridge',-87.78,41.702],['Calumet Park',-87.657,41.663],['Dolton',-87.604,41.638],['Chinatown',-87.633,41.854],['McKinley Park',-87.669,41.829],['Pilsen',-87.664,41.856],['Near West Side',-87.673,41.878],['West Town',-87.666,41.902],['Logan Square',-87.705,41.927],['Irving Park',-87.731,41.954],['Montclare',-87.801,41.93],['Belmont Cragin',-87.772,41.927],['Garfield Park',-87.714,41.881],['Little Village',-87.715,41.844],['Clearing',-87.767,41.778],['Washington Park',-87.613,41.794],['South Chicago',-87.552,41.741],['Chatham',-87.614,41.741]],
 il:[['I L L I N O I S',-88.47,41.58],['L A K E   M I C H I G A N',-87.232,41.99],['Joliet',-88.083,41.524],['Aurora',-88.32,41.758],['Naperville',-88.147,41.75],['Elgin',-88.282,42.035],['Morris',-88.421,41.358],['La Salle',-89.09,41.331],['Peru',-89.129,41.327],['Gary',-87.347,41.6],['Kankakee',-87.861,41.12],['Streator',-88.835,41.12],['Marseilles',-88.71,41.327],['Seneca',-88.61,41.31],['Yorkville',-88.45,41.642],['DeKalb',-88.75,41.93],['Evanston',-87.69,42.045],['El Paso',-89.01,40.74],['St. Charles',-88.31,41.914],['Plainfield',-88.2,41.61],['Wheaton',-88.11,41.863],['Princeton',-89.46,41.377],['Sterling',-89.69,41.787],['Peoria',-89.59,40.699]],
 ie:[['Dublin',-6.26,53.35],['Belfast',-5.93,54.598],['Edinburgh',-3.19,55.95],['Derry',-7.32,54.995],['Galway',-9.05,53.27],['Cork',-8.47,51.9],['Sligo',-8.47,54.27],['Liverpool',-2.99,53.4],['Glasgow',-4.25,55.86],['Waterford',-7.108,52.256],['Limerick',-8.63,52.66],['W A L E S',-3.61,52.6],['E N G L A N D',-1.93,52.2],['Isle of Man',-4.6,54.22],['Irish Sea',-5.34,52.96],['A T L A N T I C   O C E A N',-12.9,54.9],['Newry',-6.337,54.18],['Bann',-6.315,54.525],['Dundalk',-6.4,54.0],['Westport',-9.53,53.8],['Tralee',-9.7,52.3],['Killarney',-9.52,52.06],['Donegal',-8.11,54.65],['Aberdeen',-2.1,57.149],['Inverness',-4.224,57.478]],
 trl:[['C L O G H E R B R I E N',-9.766,52.295],['R A T A S S',-9.703,52.221],['B A L L Y S E E D Y',-9.648,52.257]],
 ocean:[['N O R T H   A T L A N T I C',-40.2,41.4],['U N I T E D   S T A T E S',-90,35],['C A N A D A',-78.4,50.3],['Greenland',-45,64.6],['Iceland',-18.91,64.9],['New York',-74,40.7],['Boston',-71.06,42.35],['Québec',-71.2,46.8],['Halifax',-63.57,44.65],['G R E A T   B R I T A I N',-2.85,52.5],['Paris',2.35,48.86],['London',-.13,51.5],['Dublin',-6.26,53.35],['Reykjavík',-21.94,64.146]]
};
let mview=null,clusters=[],mapRequest=0;
const lvPaths={};
function projectMap(){
 let w=view.clientWidth,h=view.clientHeight,b=REG[app.region].box;
 const mc=app.mc||[(b[0]+b[2])/2,(merc(b[1])+merc(b[3]))/2];
 const s=app.mz*Math.min((w-34)/(b[2]-b[0]),(h-(minor()?225:132))/(merc(b[3])-merc(b[1])));
 const ox=w/2-mc[0]*s,oy=h*.493+mc[1]*s;
 return {w,h,mc,s,ox,oy,point:(x,y)=>[ox+mapLon(x)*s,oy-merc(y)*s]}
}
function drawMap(){
 view.innerHTML=`<div class="mapstage" aria-label="${esc(REG[app.region].sub)}" role="region"><canvas id="baseMap"></canvas><div id="marks"></div></div>${btn('mapkey',app.region==='trl'?'© OpenStreetMap contributors · Townlands.ie':'Natural Earth · Chicago · U.S. Census Bureau','mapAnchor','Map key and sources','id="mapCredit"')}`;
 gesture($('.mapstage'),(x,y)=>{const {mc,s}=projectMap();app.mc=[mc[0]-x/s,mc[1]+y/s];scheduleMap()},(f,x,y)=>{mapZoom(app.mz*f,x,y);updatePercent()});
 renderMap()
}
function mapZoom(v,x=view.clientWidth/2,y=view.clientHeight*.493){
 const {w,h,mc,s}=projectMap(),z=clamp(v,.68,REG[app.region].limit);
 const delta=(1-app.mz/z)/s;
 app.mc=[mc[0]+(x-w/2)*delta,mc[1]-(y-h*.493)*delta];app.mz=z;scheduleMap()
}
function scheduleMap(){cancelAnimationFrame(mapRequest);mapRequest=requestAnimationFrame(renderMap)}
function mapLayer(k){
 if(lvPaths[k])return lvPaths[k];
 const out=new Path2D();
 for(let a of geo[k]){
  out.moveTo(a[0],-merc(a[1]));for(let i=2;i<a.length-1;i+=2)out.lineTo(a[i],-merc(a[i+1]))
 }
 return lvPaths[k]=out
}
function renderMap(){
 const cv=$('#baseMap');if(!cv)return;
 const {w,h,mc,s,ox,oy,point}=mview=projectMap(),px=Math.min(2,devicePixelRatio||1);
 cv.width=Math.ceil(w*px);cv.height=Math.ceil(h*px);cv.style.width=w+'px';cv.style.height=h+'px';
 const ctx=cv.getContext('2d'),land='#faf9f4',water='#dce7e9',district='#d1dcdc',suburb='#dfdfd8';
 ctx.setTransform(px,0,0,px,0,0);ctx.fillStyle=REG[app.region].bg;ctx.fillRect(0,0,w,h);
 ctx.setTransform(s*px,0,0,s*px,ox*px,oy*px);
 function draw(which,fill,line,weight=1){const path=mapLayer(which);if(fill){ctx.fillStyle=fill;ctx.fill(path)}if(line){ctx.lineWidth=weight/s;ctx.strokeStyle=line;ctx.stroke(path)}}
 if(app.region==='chi'){
  draw('towns',null,suburb,.78);draw('hoods',null,'#d7dbd3',.95);
  draw('parks','#ecf0e7','#e1e9df',.5);
  draw('roads',null,'#eae9e1',app.mz>3.7?1.5:.72);draw('ways',null,'#dfded6',app.mz>3.7?2.3:1.1);draw('hydro',water,'#cfdee0',.8)
 }else if(app.region==='pacific'){draw('pland',land,'#cbd8d9',.85)
 }else if(app.region==='trl'){
  const dk=1/111.26,dx=1/(111.32*Math.cos(52.27*Math.PI/180));
  ctx.beginPath();for(let i=-22;i<=22;i++){const lon=-9.702+i*dx,lat=52.269+i*dk;ctx.moveTo(lon,-merc(52.07));ctx.lineTo(lon,-merc(52.48));ctx.moveTo(-10.04,-merc(lat));ctx.lineTo(-9.4,-merc(lat))}
  ctx.strokeStyle='#e6e8de';ctx.lineWidth=.67/s;ctx.stroke();
  for(const [k,col,st] of [['kmclo','#cfdfd7','#729c8f'],['kmpin','#eadcc6','#b59870'],['kmrat','#d4e5e1','#89aba6'],['kmbal','#e6c9a3','#b4855b']])draw(k,col,st,1.2);
 }else if(['il','ind'].includes(app.region)){
  draw('mlines',null,district,1);draw('mrivers',null,'#cedfe4',1.9);draw('mlakes',water,'#cfdee0');
 }else{
  const p=app.region==='ocean'?'w':app.region==='us'?'u':app.region==='de'?'d':'i';
  draw(p+'land',land,'#cbd8d9',1);draw(p+'lines',null,district,.85);
  if(p!=='w')draw(p+'rivers',null,'#ccdcdf',p==='u'?.74:1.16);
  draw(p+'lakes',water,'#d2e0e1',.6)
 }
 ctx.setTransform(px,0,0,px,0,0);ctx.textAlign='center';ctx.textBaseline='middle';
 const accept=pl=>(app.region==='ind'&&pl.lon>-88.2&&pl.lon< -84.8&&pl.lat<41.8&&pl.lat>37.72)||(app.region==='trl'&&(pl.id==='tralee'||!!geo[pl.id]))||(app.region==='ocean'&&pl.scope!=='pacific')||(app.region==='pacific'&&['xnorf','xbny'].includes(pl.id))||(app.region==='us'&&['us','chi','il'].includes(pl.scope))||pl.scope===app.region||(app.region==='il'&&pl.scope==='chi');
 let points=[];
 for(const p of Object.values(PL)){
  if(!accept(p))continue;
  let events=EV.filter(e=>onSide(e)&&e.places.includes(p.id)&&inTime(e));if(!events.length)events=documents.filter(a=>onSide(a)&&a.places.includes(p.id)&&inTime(a));if(!events.length)continue;
  const [x,y]=point(p.lon,p.lat);if(x< -25||x>w+25||y< -25||y>h+25)continue;
  points.push({p,x,y,events})
 }
 points.sort((a,b)=>b.events.length-a.events.length);
 let cs=[];
 for(const m of points){
  let match=cs.find(q=>Math.hypot(m.x-q.x,m.y-q.y)<(minor()?36:44));
  if(match)match.list.push(m);else cs.push({x:m.x,y:m.y,list:[m]})
 }
 clusters=cs;
 let rects=cs.map(c=>[c.x-20,c.y-19,c.x+20,c.y+19]);
 const free=([x1,y1,x2,y2])=>x1>0&&x2<w&&y1>0&&y2<h&&!rects.some(([a,b,c,d])=>!(x1>c+2||x2<a-2||y1>d+3||y2<b-3));
 $('#marks').innerHTML=cs.map((c,id)=>{
  let ks=c.list.map(m=>m.p.id),all=[...new Set(c.list.flatMap(a=>a.events))],n=all.length;
  const place=c.list[0].p,hyp=c.list.every(m=>/memory|possible|probable|research|check|inquiry|working/i.test(m.p.kind)),context=c.list.every(m=>m.p.kind==='Context');
  let text=place.name;
  if(ks.length>1){
   if(ks.includes('lowe')&&ks.includes('union'))text='Auburn Gresham';
   if(ks.includes('chi')||app.region==='ocean'&&place.scope==='chi')text='Chicago';
   if(ks.includes('ireland')&&ks.includes('scotland'))text='Ireland & Scotland';
   if(ks.includes('ireland')&&!ks.includes('scotland'))text='Ireland';
  }
  const size=27+Math.min(16,Math.sqrt(n)*3.05);
  const diff=3.14*text.length+6,box=[c.x-diff,c.y+size/2+1,c.x+diff,c.y+size/2+23],ok=free([box[0],box[1]+8,box[2],box[3]])&&c.y<h-102;
  if(ok)rects.push(box);
  return btn('pin:'+id,`<span class="bubble">${n}</span><span class="ptxt" ${ok?'':'style="display:none"'}>${esc(text)}</span>`,'pin'+(hyp?' hyp':context?' ctx':''),c.list.map(m=>m.p.name).join(' · ')+' · '+n+(n===1?' entry':' entries'),`style="left:${c.x}px;top:${c.y}px;--diam:${size}px"`)
 }).join('');
 if(!cs.length)$('#marks').innerHTML='<div class="mapEmpty"><h3>No entries in this view</h3>'+btn('mapclear','See the Atlantic map for all years '+ic('right',13),'softAction')+'</div>';
 for(let [txt,lon,lat] of labels[app.region]){
  let [x,y]=point(lon,lat),major=txt===txt.toUpperCase(),aqua=/LAKE|L A K E|A T L A N T I C|Sea|^Bann$/.test(txt);
  const tw=textLen(txt,major?10:11,'Labels')/2+6,box=[x-tw,y-9,x+tw,y+9];
  if(!free(box)||y<(minor()?103:64)||y>h-(minor()?140:75))continue;rects.push(box);
  ctx.font=(major?'10':'11')+'px Labels';ctx.lineWidth=2.8;ctx.strokeStyle=aqua?'#e1ebec':'#faf9f4e2';ctx.strokeText(txt,x,y);ctx.fillStyle=aqua?'#899fa8':major?'#a2a49a':'#92958b';ctx.fillText(txt,x,y)
 }

}
function choosePlace(k){
 let p=PL[k];followSide(p);app.region=p.scope==='us'&&p.lon>-87.9&&p.lon< -84.93&&p.lat>37.8&&p.lat<40.3?'ind':p.scope==='ie'&&(p.id==='tralee'||geo[k])?'trl':p.scope;app.mc=projected(p);app.mz=app.region==='trl'?(k==='tralee'?1:2.8):p.scope==='chi'?3.65:p.scope==='il'?1.5:1.45;app.epoch='all';
 setView('places',true);drawPlace(k)
}
function pickPin(index){
 const c=clusters[index];if(!c)return;
 if(c.list.length===1){drawPlace(c.list[0].p.id);return}
 const all=c.list.map(m=>m.p);
 showSide('cluster',index,
  `<h2>${all.length} places</h2><p class="intro">${esc(REG[app.region].sub)} · ${period()[1]}</p>`+
  c.list.map(m=>btn('place:'+m.p.id,ic('pin')+`<span>${esc(m.p.name)}<small>${m.events.length} ${m.events.length===1?'event or record':'entries'} · ${esc(m.p.kind)}</small></span><span class="push">${ic('right',13)}</span>`,'softline')).join('')+
  btn('cluster:'+index,ic('full')+'Separate places','solid wide'))
}
function expandCluster(i){
 const c=clusters[i],ps=c.list.map(m=>m.p),xs=ps.map(p=>mapLon(p.lon)),ys=ps.map(p=>merc(p.lat));
 closeSide(true);
 if(app.region==='ocean'&&!ps.some(p=>p.scope==='ocean')){app.region=ps.every(p=>p.scope==='de')?'de':ps.every(p=>p.scope==='ie')?'ie':ps.some(p=>p.scope==='us')?'us':'il';app.mc=null;app.mz=1;drawNav();drawMap();return}
 if(app.region==='us'&&ps.every(p=>p.lon>-88&&p.lon< -84.93&&p.lat>37.8&&p.lat<40.3)){app.region='ind';app.mc=null;app.mz=1;drawNav();drawMap();return}
 if(app.region==='us'&&!ps.some(p=>p.scope==='us')){app.region='il';app.mc=null;app.mz=1;drawNav();drawMap();return}
 if(app.region==='ie'&&ps.every(p=>p.id==='tralee'||geo[p.id])){app.region='trl';app.mc=null;app.mz=1;drawNav();drawMap();return}
 if(app.region==='il'&&ps.every(p=>p.scope==='chi')){app.region='chi';app.mc=null;app.mz=1;drawNav();drawMap();return}
 const avg=v=>(Math.min(...v)+Math.max(...v))/2;
 app.mc=[avg(xs),avg(ys)];
 const dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys);
 app.mz=Math.min(REG[app.region].limit,Math.max(1.6*app.mz,app.mz*Math.min(view.clientWidth/(Math.max(.0005,dx)*mview.s*2.2),view.clientHeight/(Math.max(.0005,dy)*mview.s*2.2))));
 drawMap();controls()
}


;
let slots=new Map(),indices=new Map(),limit=1,homeZoom=true;
function indexKin(){
 slots.clear();indices.clear();
 function add(k,n,g,path){
  const p=P[k];if(!p||path.includes(k)||g>12)return;
  slots.set(n,p);indices.set(k,n);
  const parents=p.parentsIds.concat(p.leadParents||[]).map(getP);
  for(let i=0;i<parents.length;i++){
   const off=parents[i].sex==='F'?1:parents[i].sex==='M'?0:i;
   add(parents[i].id,2*n+off,g+1,[...path,k])
  }
 }
 if(app.roots.length===2){add(app.roots[0],2,0,[]);add(app.roots[1],3,0,[])}
 else add(app.roots[0],1,0,[]);
 limit=Math.max(1,Math.floor(Math.log2(Math.max(...slots.keys())))+1)
}
const pairRoot=()=>app.roots.length===2;
const atHome=()=>app.roots.join()===edition.roots.join();
const chartPerson=n=>slots.get(n),stemNumber=p=>indices.get(p.id);
const branchState=p=>p.lead?' inquiry':p.probable?' tentative':'';
function resetTree(roots=edition.roots){
 app.roots=roots.slice();indexKin();app.gens=Math.min(limit,5+Number(pairRoot()));
 app.focus='';app.tx=0;app.ty=0;app.zoom=1;app.collapsed.clear();
 if(limit<=2&&!pairRoot())app.chart='pedigree'
}
function chartLabel(p){
 if(p.short)return p.short;
 if(p.given.split(' ').length>1&&p.name.length>16)return p.given.split(' ')[0]+' '+p.given.split(' ')[1][0]+'. '+p.surname;

 return p.name
}
function drawPeople(){
 const cards=allP.filter(p=>onSide(p)).sort(byName),map={};
 for(const p of cards){const k=(p.surname||p.name).slice(0,1);(map[k]??=[]).push(p)}
 view.innerHTML=`<div class="surface scroll"><section class="everyone"><header class="introHead"><div class="eyeline">${esc(groupLabel())}</div><h1>People in the tree</h1><p>${cards.length} people, ordered by surname</p></header>
 ${Object.entries(map).map(([x,list])=>`<section><h2>${esc(x)}</h2><div class="peoplegrid">${list.map(p=>personRow(p.id)).join('')}</div></section>`).join('')}</section></div>`
}
function drawTree(){
 if(app.chart==='people')return drawPeople();
 const w=view.clientWidth,h=view.clientHeight;
 const shown=app.gens-(pairRoot()?1:0);
 const hasProb=[...slots.entries()].some(([n,p])=>p.probable&&n<2**app.gens);
 const hasLead=[...slots.entries()].some(([n,p])=>p.lead&&n<2**app.gens);
 const rootnames=app.roots.map(k=>personName(P[k])).join(' and ');
 view.innerHTML=`<svg id="treeSvg" class="surface" viewBox="0 0 ${w} ${h}" width="100%" height="100%" aria-label="Ancestors of ${esc(rootnames)}">${app.chart==='fan'&&limit>1?fanTree(w,h):pedigree(w,h)}</svg>
 <div class="treeHelpLine">Tap a name to see their story</div><div class="familyLabel">${!atHome()?btn('homeTree',ic('back',16)+' Original tree','backToTree'):''}${(hasProb||hasLead)?btn('treeHelp','<i class="leadMark"></i> '+(hasLead?'With leads':'Probable link'),'legend','How to read the branches'):''}</div>
 <div class="treePrompt">${btn('chart:people',ic('people',16)+' All '+allP.length+' people','neutral')}${btn('view:summary',ic('book')+' Read the book','mainAction')}</div>`;
 const svg=$('#treeSvg');setTree();gesture(svg,(x,y)=>{app.tx+=x;app.ty+=y;setTree()},(f,x,y)=>{treeZoom(app.zoom*f,x,y);updatePercent()});
 svg.addEventListener('pointermove',e=>{
  const node=e.target.closest('[data-person]'),hint=$('#hint');
  if(!node||e.buttons||e.pointerType==='touch'){hint.hidden=true;return}
  const p=P[node.dataset.person];hint.textContent=[display(p),p.span,p.lead?'Research lead':p.probable?'Probable connection':''].filter(Boolean).join(' · ');hint.hidden=false;
  hint.style.left=clamp(e.clientX-hint.offsetWidth/2,7,w-hint.offsetWidth-7)+'px';hint.style.top=Math.max(12,e.clientY-49)+'px'
 });
 svg.addEventListener('pointerleave',()=>$('#hint').hidden=true)
}
function showTree(k){
 let p=P[k];if(!p)return;
 closeSide();app.branch=edition.key;
 if(!atHome())resetTree();
 if(!indices.has(k)){
  if(p.parentsIds.length||p.leadParents?.length){app.chart='pedigree';resetTree([k])}
  else if(p.childrenIds.length){app.chart='pedigree';resetTree([p.childrenIds[0]])}
  else{app.chart='people';setView('tree',true);view.querySelector(`[data-do="person:${k}"]`)?.scrollIntoView({block:'center'});return}
 }
 app.focus=k;app.gens=limit;app.collapsed.clear();app.zoom=1;app.tx=0;app.ty=0;
 if(app.chart==='people')app.chart='fan';
 setView('tree',true);
 const elem=svgNode(k);
 if(elem){elem.focus({preventScroll:true});const b=elem.getBoundingClientRect();if(minor()||b.left<20||b.right>innerWidth-20){
 const x=b.left+b.width/2,y=b.top+b.height/2;treeZoom(minor()?1.75:1.23,x,y);app.tx+=innerWidth/2-x;app.ty+=innerHeight/2-y;setTree();updatePercent()
 }}
}
const svgNode=k=>view.querySelector(`[data-person="${k}"]`);
function openLocations(){
 const loc=Object.values(PL).filter(p=>onSide(p)&&(EV.some(e=>e.places.includes(p.id)&&onSide(e)&&inTime(e))||documents.some(a=>a.places.includes(p.id)&&onSide(a)&&inTime(a)))).sort((a,b)=>a.name.localeCompare(b.name));
 dialog('Find a place',`<div class="searchRow">${ic('search',20)}<input type="search" aria-label="Place name" id="placeInput" placeholder="Town, street, county or country"></div><div class="resultset" id="placeList"></div>`);
 const draw=()=>{
  const words=splitWords($('#placeInput').value);
  $('#placeList').innerHTML=loc.filter(p=>hits(fold(p.name+' '+p.sub),words)).map(p=>btn('locate:'+p.id,ic('pin')+`<span>${esc(p.name)}<small>${esc(p.sub)}</small></span>`+ic('right'),'rowline')).join('')||'<p>No places match these filters.</p>'
 };
 $('#placeInput').oninput=draw;draw()
}
let geo=null,mapPromise;
async function mapView(){
 if(!geo){
  view.innerHTML='<div class="empty">Opening the atlas…</div>';
  try{geo=await(mapPromise||=resources.maps())}
  catch{mapPromise=null;if(app.view==='places')view.innerHTML='<div class="empty">Couldn’t open the map. '+btn('mapclear','Try again','neutral')+'</div>';return}
 }
 if(app.view==='places')drawMap()
}
function plot(k){if(!PL[k])return;app.view='places';closeModal();closeSide();drawNav();
 if(geo)choosePlace(k);
 else mapView().then(()=>{if(app.view==='places'&&geo)choosePlace(k)})
}

;
const fold=t=>norm(t).replace(/['‘]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const fullnameIndex=new Map(allP.map(p=>[p.id,fold([p.name,p.short,p.nick,p.given+' '+p.surname,...p.aliases].join(' '))]));
const splitWords=s=>unique(fold(s).split(/\s+/).filter(Boolean));
const hits=(txt,ws)=>ws.every(w=>txt.includes(w));
const coverIds=(data.edition.featured||[]).map(k=>A[k]).filter(Boolean);
const category=a=>/portrait|photogra|photo|picture|snapshot/.test(a.type.toLowerCase())?'Pictures':/yearbook|school|college|alumni|annual/i.test(a.type)?'School days':/newspaper|press|clipping|obituary|periodical/i.test(a.type)?'Newspapers':/military|draft|war |navy|veteran|army|morning report|payroll|troop|ship log|service|flight|marine|regiment|squadron|naval|muster|enlist|orders|union army|deck log|uss |discharge/i.test(a.type)?'Military':/census|enumerat/i.test(a.type)?'Census':/birth|baptism|parish|death|marriage|church|civil re|burial|cemetery/i.test(a.type)?'Family records':/map|directory|address|plan|plat|atlas|street|property/i.test(a.type)?'Addresses & maps':'Other';
const types=['Pictures','School days','Newspapers','Family records','Military','Census','Addresses & maps','Other'];
const visibleRecords=()=>app.person&&P[app.person]?.lead?P[app.person].art.map(getA):documents;
const categories=new Map(Object.values(A).map(a=>[a.id,category(a)]));
const familyOrder=list=>{
 const rank=a=>{let i=coverIds.indexOf(a);return i>=0?i:100+types.indexOf(categories.get(a.id))+(a.context?10:0)};
 return list.slice().sort((a,b)=>rank(a)-rank(b)||(a.year||3000)-(b.year||3000))
};
const personText=ids=>ids.map(i=>fullnameIndex.get(i)).join(' ');
const plainText=s=>s.replace(/\[([^\]|]*)\|([^\]]*)\]/g,'$2').replace(/\*/g,'');
const artWords=new Map(Object.values(A).map(a=>[a.id,fold([a.name,a.type,categories.get(a.id),a.year,a.date,a.credit,a.caption,a.transcript,a.story,personText(a.people),...a.places.map(k=>PL[k]?.name)].join(' '))]));
function subset(list,ws){
 return list.filter(a=>(!app.person||a.people.includes(app.person))&&(!ws.length||hits(artWords.get(a.id),ws)))
}
const sorts=[['family','Featured first'],['old','Oldest first'],['recent','Newest first'],['name','Title A–Z']];
function selectBox(id,lbl,items,v){
 return `<label class="selectbox"><span>${esc(lbl)}</span><select id="${id}">${items.map(([id,n])=>`<option value="${esc(id)}" ${String(id)===String(v)?'selected':''}>${esc(n)}</option>`).join('')}</select>${ic('down',15)}</label>`
}
function viewChoice(){
 const list=allP.filter(p=>p.art.length&&p.art.some(k=>onSide(A[k]))).sort(byName);
 return `<label class="selectbox choose"><span>Family member</span>${btn('choose',esc(app.person?personName(P[app.person]):'Everyone')+ic('down'),'','Choose a family member','id="choose"')}</label>`
}
function personPicker(){
 dialog('Whose records would you like to see?',`<div class="searchRow">${ic('search',21)}<input type="search" id="chooseInput" placeholder="Type a name or nickname" aria-label="Find a family member"></div><div id="chooseList" class="resultset"></div>`,'picker');
 const el=$('#chooseInput'),matches=$('#chooseList');
 const people=allP.map(p=>[p,p.art.filter(k=>onSide(A[k])).length]).filter(([p,n])=>n>0).sort(([p],[q])=>byName(p,q));
 const starred=unique([...edition.roots,...(edition.people||[])]).map(k=>people.find(([p])=>p.id===k)).filter(Boolean).slice(0,8);
 const item=([p,n])=>personRow(p.id,[p.lead?'Tree lead':p.nick||'',p.span,n+' record'+(n===1?'':'s')].filter(Boolean).join(' · '),'pick');
 function draw(){
  const w=splitWords(el.value);let r=w.length?people.filter(([p])=>hits(fullnameIndex.get(p.id),w)):people;
  matches.innerHTML=(w.length?'':btn('pick:all',ic('people',21)+' Everyone'+(app.person?'':' '+ic('check',15)),'allPeople')+'<h3>Start here</h3>'+starred.map(item).join('')+'<h3>By surname</h3>')+(r.length?r.map(item).join(''):'<p class="intro">No records match that name. Try a surname.</p>');matches.scrollTop=0
 }
 el.oninput=draw;el.onkeydown=e=>{if(e.key==='Enter')$('button',matches)?.click()};draw()
}
function choosePerson(k){
 const p=P[k];if(p)followSide(p);
 closeModal();closeLight();closeSide();app.person=p?k:'';app.kind='all';app.q='';app.sort='family';
 setView('artifacts',true)
}
function drawGallery(){
 let who=P[app.person];
 if(who&&!who.art.some(k=>onSide(A[k]))){app.person='';who=null}
 const all=visibleRecords().filter(onSide),filtered=all.filter(a=>!who||a.people.includes(who.id)),opts=types.map(t=>[t,filtered.filter(a=>categories.get(a.id)===t).length]).filter(r=>r[1]).map(([t,n])=>[t,t+' ('+n+')']);
 if(!opts.find(r=>r[0]===app.kind))app.kind='all';
 view.innerHTML=`<div class="surface scroll" id="gallery"><section class="collection"><header class="introHead"><div class="eyeline">${esc(groupLabel())}</div><h1>${who?esc(personName(who)):'Family artifacts'}</h1></header>
 <div class="filters">${viewChoice()}${selectBox('kind','Type',[['all','All types'],...opts],app.kind)}
 ${selectBox('order','Sort',sorts,app.sort)}
 <label class="selectbox findbox"><span>Find a record</span><input id="within" type="search" value="${esc(app.q)}" placeholder="Try a place or year"></label></div>
 <div class="resulthead"><div id="howMany" aria-live="polite"></div><div>${who?smallLink('person:'+who.id,'View profile'):''}${btn('clearArts','Clear filters','clear','','id="clearArts"')}</div></div>
 <div id="results"></div></section></div>`;
 $('#kind').onchange=e=>{app.kind=e.target.value;refreshGallery()};
 $('#order').onchange=e=>{app.sort=e.target.value;refreshGallery()};
 $('#within').oninput=e=>{app.q=e.target.value;refreshGallery()};refreshGallery()
}
function artCard(a,index=false){
 const r=categories.get(a.id),name=app.person?P[app.person]:P[a.people[0]];
 const note=[a.date&&a.date.length<31?a.date:a.year||'',index?a.type:r].filter(Boolean).join(' · ');
 return btn('art:'+a.id,`<span class="surfacePic">${pic(a.id,'small',a.name)}</span><span class="artInfo"><small>${esc(note)}</small><strong>${esc(a.name)}</strong>${index?'<span class="idxdesc">'+esc(a.caption)+'</span>':''}<span class="artby">${name?esc(personName(name)):''}${a.people.length>1?' and '+(a.people.length-1)+' more':''}</span></span>${index?ic('right',17):''}`,index?'idxrow':'artifact','Open '+a.name)
}
let artSequence=[],seenCards=0;
function refreshGallery(){
 const q=splitWords(app.q);let r=subset(visibleRecords().filter(a=>onSide(a)&&(app.kind==='all'||categories.get(a.id)===app.kind)),q);
 if(app.sort==='family')r=familyOrder(r);
 else if(app.sort==='name')r.sort((a,b)=>a.name.localeCompare(b.name));
 else r.sort((a,b)=>(app.sort==='old'?1:-1)*((a.year||0)-(b.year||0))||a.name.localeCompare(b.name));
 artSequence=r.map(a=>a.id);seenCards=0;
 $('#howMany').textContent=r.length.toLocaleString()+' record'+(r.length===1?'':'s');
 $('#clearArts').hidden=!(app.person||q.length||app.kind!=='all'||app.sort!=='family');
 $('#results').innerHTML=r.length?`<div id="artGrid" class="${app.gallery==='cards'?'tiles':'index'}"></div><div id="galleryMore"></div>`:`<div class="empty"><h2>No matching records</h2><p>Try fewer filters or a different spelling.</p>${btn('clearArts','Show all records','mainAction')}</div>`;
 if(r.length)moreArts()
}
function moreArts(){
 const focus=seenCards>0;let n=seenCards,grid=$('#artGrid'),dest=$('#galleryMore');if(!grid)return;
 const ids=artSequence.slice(n,n+(app.gallery==='cards'?48:32));
 grid.insertAdjacentHTML('beforeend',ids.map(k=>artCard(A[k],app.gallery!=='cards')).join(''));seenCards+=ids.length;
 dest.innerHTML=seenCards<artSequence.length?btn('moreArts','Show more records '+ic('down')+' ('+(artSequence.length-seenCards)+' left)','neutral'):'';
 if(focus)grid.children[n]?.focus({preventScroll:true})
}
const timelineRows=()=>EV.filter(e=>onSide(e)&&inTime(e)&&(app.stories==='all'||e.story));
function drawTimeline(){
 const rows=timelineRows();
 view.innerHTML=`<div class="scroll surface" id="history"><div class="historyInner"><div class="introHead"><div class="eyeline">${esc(groupLabel())}</div><h1>Family timeline</h1></div>
 <div class="ribbon">${rows.map((x,i)=>{
 const first=x.art[0],picc=first?btn('art:'+first,pic(first,'small',A[first].name),'paper','Open '+A[first].name):'';
 return `<section class="moment" id="time-${x.id}"><div class="year">${rows[i-1]?.year===x.year?'':x.year}</div><div class="momentBody ${picc?'':'noArt'}">${picc}<div><div class="eyeline">${esc(x.date)}</div>${btn('event:'+x.id,esc(x.title),'eventName')}<p>${esc(x.text)}</p>${peopleIn(x.people.slice(0,2))}${x.people.length>2?smallLink('event:'+x.id,'and '+(x.people.length-2)+' more'):''}</div></div></section>`
 }).join('')||'<div class="empty"><h2>No entries for this period</h2>'+btn('epoch:all','See all years','neutral')+'</div>'}</div></div></div>`
}
const eras=[[0,'The early generations'],[1880,'Households and trades'],[1900,'At the turn of the century'],[1917,'Work, war and new homes'],[1930,'Growing up in the thirties'],[1940,'On the eve of war'],[1942,'In uniform'],[1944,'Across two oceans'],[1945,'The journeys home'],[1946,'After the war'],[1960,'Later generations']];
const getEra=c=>eras.filter(it=>c.year>=it[0]).at(-1)[1];
const activeChapters=()=>CH.filter(onSide);
const activeChapter=()=>activeChapters().find(c=>c.id===app.chapter)||activeChapters()[0];
function inlineText(t){
 return esc(t).replace(/\*([^*\n]+?)\*/g,'<em>$1</em>').replace(/\[([\w-]+)\|([^\]]+?)\]/g,(_,k,label)=>{
 const type=P[k]?'person':A[k]?'art':PL[k]?'place':S[k]?'src':'';
 return type?btn(type+':'+k,label,'inlineLink'):label})
}
function bookImage(k,spot){
 const a=A[k],s=a.spots[spot],variant=!!s&&pictures[k]?.['z'+spot]?'z'+spot:'large';
 return btn('art:'+k+(s?':'+spot:''),pic(k,variant,a.name)+`<span class="expand">${ic('full',15)}</span>`,'bookimage','Enlarge '+a.name)
}
// A detail can be displayed inside the original page even when it has no separately stored image.
// Keep the full record in the normal viewer and reserve its space as images load.
function companion(k,spot,readingRect){
 const a=A[k],s=a.spots[spot],crop=readingRect||(s&&!pictures[k]?.['z'+spot]);
 const variant=s&&!crop?'z'+spot:'large';
 const v=pictures[k][variant];
 let w=v[4],h=v[5],extra='',img=pic(k,variant,a.name);
 if(crop){
  const [x,y,dx,dy]=readingRect||s.rect;
  const padX=Math.min(a.iw*.019,dx*.06),padY=Math.min(a.ih*.019,dy*.22);
  const left=Math.max(0,x-padX),top=Math.max(0,y-padY);
  const cw=Math.min(a.iw,x+dx+padX)-left,ch=Math.min(a.ih,y+dy+padY)-top;
  w=Math.round(cw*v[4]/a.iw);h=Math.round(ch*v[5]/a.ih);
  extra='style="--pw:'+100*a.iw/cw+'%;--ph:'+100*a.ih/ch+'%;--pl:'+(-100*left/cw)+'%;--pt:'+(-100*top/ch)+'%;"';
 }
 const ratio=w/Math.max(h,1);
 const width=Math.min(680,Math.round(550*ratio),Math.max(310,w));
 const inner='<span class="paperDetail'+(crop?' framed':'')+'" '+extra+'>'+img+'</span>';
 const style='style="--natural:'+width+'px;--shape:'+w+'/'+h+'"';
 const label='Enlarge '+a.name;
 const control=btn('art:'+k+(s?':'+spot:''),inner+'<span class="expand">'+ic('full',15)+'</span>','bookimage detailButton'+(ratio>3?' strip':''),label,style);
 return {control,ratio}
}
function extraIllustration(p,attr,caption){
 const pics=[companion(p.art,p.spot,p.second?null:p.detailRect)];
 if(p.second)pics.push(companion(p.second,p.spot2,p.detailRect));
 const stack=pics.some(x=>x.ratio>2.6);
 const columns=pics.length>1&&!stack?' pair':'';
 return '<figure '+attr+' class="study"><div class="bookpics'+columns+'">'+pics.map(it=>it.control).join('')+'</div><figcaption>'+caption+'</figcaption></figure>'
}
function chapterCollection(ch){
 const list=(ch.related||[]).map(getA).filter(Boolean);
 if(!list.length)return '';
 const cards=items=>items.map(a=>btn('art:'+a.id,
  '<span class="chapterThumb">'+pic(a.id,'small','')+'</span><span><small>'+esc(a.date||a.year||a.type)+'</small><strong>'+esc(a.name)+'</strong></span>'+ic('right',18),'chapterRecord','Open '+a.name)).join('');
 const extra=list.length-3;
 return '<section class="chapterCollection"><h3>More from this chapter</h3>'+cards(list.slice(0,3))+(extra>0?'<details><summary><span>See '+extra+' more '+(extra===1?'record':'records')+'</span><span>Show fewer records</span></summary>'+cards(list.slice(3))+'</details>':'')+'</section>'
}
function drawBook(part){
 const list=activeChapters(),ch=activeChapter(),ix=list.indexOf(ch);
 app.chapter=ch.id;
 let n=0,s=ch.parts.map((p,j)=>{
  let note=p.sources?.length?btn('source:'+p.sources.join(','),String(++n),'noteNum','Sources for note '+n):'';
  const t=inlineText(p.text||''),attr='id="part-'+j+'"';
  if(p.kind==='head')return '<h3 '+attr+'>'+t+'</h3>';
  if(p.kind==='quote')return '<blockquote '+attr+'>'+t+note+'<cite>'+esc(p.credit)+'</cite></blockquote>';
  if(p.kind==='text')return '<p '+attr+'>'+t+note+'</p>'+(p.journey?journalButton():'')+(p.listen?oralLink():'');
  if(p.supplement)return extraIllustration(p,attr,t);
  return `<figure ${attr}><div class="bookpics ${p.second?'pair':''}">${bookImage(p.art,p.spot)}${p.second?bookImage(p.second,p.spot2):''}</div><figcaption>${t}</figcaption></figure>`
 }).join('');
 view.innerHTML=`<div id="reading" class="surface scroll"><article class="readColumn">
 <header class="bookheading">${ix===0?'<h1>'+esc(groupLabel())+'</h1>':''}
 <div class="epigraph">${btn('contents',esc(getEra(ch)),'eraButton')}</div>
 <div class="dateLine">${esc(ch.place)} · ${esc(ch.date)}</div>
 <h2>${esc(ch.title)}</h2></header>
 <div class="prose">${s}</div>
 ${chapterCollection(ch)}<div class="bookEnd">${peopleIn(ch.people)}${linkedSources(ch.sources)}</div>
 <div class="nextPrev">${ix>0?btn('chapter:'+list[ix-1].id,ic('left',17)+' Previous','neutral'):''}
 ${ix<list.length-1?btn('chapter:'+list[ix+1].id,'Next chapter '+ic('arrow',18),'mainAction'):btn('chapter:'+list[0].id,'Return to the beginning','mainAction')}</div>
 ${ix<list.length-1?'<div class="nextTitle">'+esc(list[ix+1].title)+'</div>':'<div class="nextTitle">End of the book</div>'}
 </article></div><div class="bookRail" aria-label="Reading progress">${unique(list.map(c=>getEra(c))).map((e,m)=>btn('chapter:'+list.find(c=>getEra(c)===e).id,'<span>'+esc(e)+'</span>',getEra(ch)===e?'current':'',e)).join('')}</div>`;
 if(part!==undefined&&Number.isInteger(+part))requestAnimationFrame(()=>{const mark=$('#part-'+part);if(mark){mark.classList.add('found');mark.scrollIntoView({block:'center'})}})
}
function goChapter(k,j){
 const c=chaptersBy.get(k);if(!c)return;
 followSide(c);app.chapter=k;closeModal();closeLight();closeSide();app.view='summary';drawNav();drawBook(j)
}
function contents(){
 const list=activeChapters(),current=activeChapter();let prev='';
 const html=list.map((c,i)=>{const e=getEra(c),t=e===prev?'':`<h3>${esc(e)}</h3>`;prev=e;
 return t+btn('chapter:'+c.id,`<span class="tocno">${i+1}</span><span>${esc(c.title)}<small>${c.year} · ${esc(c.place)}</small></span>${ic('right',15)}`,'rowline'+(c.id===current.id?' now':''))}).join('');
 showSide('contents',app.branch,`<div class="eyeline">${esc(groupLabel())}</div><h2>Contents</h2><p class="intro">${list.length} chapters · ${list[0].year} onward</p>${html}`);
 if(current!==list[0])$('.now',side)?.scrollIntoView({block:'center'})
}

;
let lightState=null,imgToken=0;
function relatedStory(a){
 const chapters=unique([a.read,...a.chapters]).map(k=>chaptersBy.get(k)).filter(Boolean);
 const events=a.events.map(k=>eventsBy.get(k)).filter(Boolean);
 const first=chapters.find(c=>c.id===app.chapter&&app.view==='summary')||chapters[0];
 const avoid=new Set(['this','that','their','here','where','with','from','when','year','there','which','about','they','name','page','read','house','family','same','other','were','them','would','what']);
 const meaningful=s=>new Set(fold(s).split(' ').filter(w=>w.length>3&&!avoid.has(w)));
 const words=meaningful(a.name+' '+a.caption+' '+a.date);
 function match(t,sources){
  if(!t||t===a.caption||t===a.transcript||t.length<46)return -100;
  const v=meaningful(plainText(t)),same=[...v].filter(w=>words.has(w)).length;
  if(same>words.size*.75&&same>v.size*.74)return -100;
  return same+(sources?.includes(a.sources[0])?7:(sources?.some(k=>a.sources.includes(k))?2:0))
 }
 let text=a.story||'',link='',selected=null,top=-1;
 function offer(t,n,l){
  if(n<=top||t===a.caption||!t||a.story)return;
  selected=plainText(t);top=n;if(!first)link=l
 }
 if(first){
  let part=first.parts.findIndex(p=>p.art===a.id||p.second===a.id);
  first.parts.forEach((p,j)=>{
   if(p.kind!=='text')return;
   const n=match(p.text,p.sources)+3-Math.abs(j-part)*.9;
   offer(p.text,n,'')
  });
  link=btn('chapter:'+first.id+':'+Math.max(0,part),ic('book')+'Read “'+esc(first.title)+'” '+ic('right',15),'darkLink')
 }
 for(const e of events){
  const n=match(e.text,e.sources)+(e.art[0]===a.id?1:.3)-(Math.min(Math.abs(e.year-a.year),6)/3);
  offer(e.text,n,btn('event:'+e.id,ic('clock')+'Open in timeline','darkLink'))
 }
 const family=a.people.map(k=>P[k]).filter(Boolean);
 const p=family.find(p=>p.id===app.person)||family[0];
 if(p&&(!selected||top<1.5)&&p.story&&p.story!==a.caption&&!text){
  const paras=p.story.split(/(?<!\b[A-Z])(?<!\bMrs)(?<=[.!?])\s+(?=[A-Z])/g);
  let mid=0,rank=0;
  paras.forEach((t,j)=>{const score=match(t);if(score>rank){rank=score;mid=j}});
  const start=Math.min(Math.max(0,mid-1),Math.max(0,paras.length-3));
  selected=paras.slice(start,start+3).join(' ').trim()||p.story;
  if(!first)link=btn('person:'+p.id,ic('people')+'About '+esc(personName(p)),'darkLink')
 }
 text=text||selected||p?.story||'';
 if(text.length>515){const cut=text.slice(0,510);text=cut.lastIndexOf('. ')>170?cut.slice(0,cut.lastIndexOf('. ')+1):cut.slice(0,cut.lastIndexOf(' '))+'…'}
 if(text===a.caption)return link;
 return text?`<section class="inStory"><h3>In the family story</h3><p>${esc(text)}</p>${link}</section>`:link
}
function lightSequence(k){
 if(!side.hidden&&pages.at(-1)?.kind==='person'){
  const list=familyOrder(P[pages.at(-1).id].art.map(getA)).map(a=>a.id);
  if(list.includes(k))return list
 }
 if(app.view==='artifacts'&&artSequence.includes(k))return artSequence;
 if(app.view==='summary'&&side.hidden){
  const ch=activeChapter(),list=unique([...ch.parts.flatMap(p=>[p.art,p.second].filter(Boolean)),...(ch.related||[])]);
  if(list.includes(k))return list
 }
 const a=A[k],alternates=unique([k,...a.compare,...(a.people.length?P[a.people[0]].art:[])]).filter(x=>A[x]);
 return alternates
}
function openLight(k,spot){
 if(!A[k])return;
 closeModal();hidePop();
 if(!lightState)light.back=document.activeElement;
 if(!lightState||!lightState.seq.includes(k))lightState={seq:lightSequence(k)};
 Object.assign(lightState,{key:k,showInfo:true,spot:spot!==undefined&&A[k].spots[+spot]?+spot:-1,compare:'',rotate:0});
 light.hidden=false;syncLayer();drawLight()
}
function closeLight(){
 if(light.hidden)return;
 if(document.fullscreenElement===light)document.exitFullscreen().catch(()=>{});
 light.hidden=true;light.innerHTML='';lightState=null;imgToken++;syncLayer();if(light.back?.isConnected)light.back.focus({preventScroll:true})
}
function moveLight(d){
 if(!lightState)return;
 const l=lightState,i=l.seq.indexOf(l.key)+d;
 if(i>=0&&i<l.seq.length)openLight(l.seq[i])
}
function drawLight(){
 if(!lightState)return;
 const l=lightState,a=A[l.key],n=l.seq.indexOf(l.key);
 const sc=a.spots.map((s,j)=>btn('spot:'+j,ic('full',16)+esc(s.label),'spotbutton'+(j===l.spot?' active':''))).join('');
 const docs=a.sources.map(k=>S[k]).filter(Boolean);
 light.className=l.showInfo?'info':'only';
 light.innerHTML=`<div class="vtop">
 <div class="vcounter">${l.seq.length>1?n+1+' &nbsp;/&nbsp; '+l.seq.length:'Artifact'}</div>
 <div class="vactions">${btn('saveImg',ic('downfile',18)+'<span>Save image</span>','darkAction','Save image')}${btn('toggleInfo',ic('info',18)+'<span>Details</span>','darkAction','Toggle details')}${btn('exitLight',ic('close',19)+' Close','darkAction closeView','Close viewer')}</div></div>
 <div class="vbody">
 <div class="vmain">
 <div class="vbox ${l.compare?'compare':''}"><div id="viewerA" class="imagepan" aria-label="Image. Use the controls below to magnify."></div>${l.compare?'<div id="viewerB" class="imagepan"></div>':''}</div>
 ${n>0?circle('move:-1','left','Previous record','prevPic'):''}${n+1<l.seq.length?circle('move:1','right','Next record','nextPic'):''}
 <div class="vtools">
 ${l.compare?btn('compare:off','One page','darkAction'):''}${btn('imgZoom:-',ic('minus',19),'','Zoom out')}
 ${btn('imgZoom:fit','Fit','zoomlabel','Fit image to window','id="picZoom"')}
 ${btn('imgZoom:+',ic('plus',19),'','Zoom in')}${btn('rotate','↻','rotatebutton','Rotate clockwise')}${btn('fitImage',ic('full',17),'','Show full page')}</div>
 <div class="vcaption">${esc(a.name)}${l.compare?' &nbsp; / &nbsp; '+esc(A[l.compare].name):''}</div>
 </div>
 <aside class="vinfo scroll" id="artifactInfo">
 <div class="artmeta">${esc([a.hidden?'Tree lead':'',a.type,a.date].filter(Boolean).join(' · '))}</div>
 <h2>${esc(a.name)}</h2>
 <p class="caption">${esc(a.caption)}</p>
 ${a.people.length?`<div class="darkPeople">${a.people.map(k=>btn('person:'+k,esc(personName(P[k]))+ic('right',13))).join('')}</div>`:''}
 ${relatedStory(a)}
 ${sc?`<section class="spotList"><h3>Look closer</h3>${sc}${btn('fitImage','Show whole page','darkLink')}<p id="spotWhy">${esc(a.spots[l.spot]?.why||'')}</p></section>`:''}
 ${a.transcript&&a.transcript!==a.caption?`<details><summary>Read the text</summary><p class="transcript">${esc(a.transcript)}</p></details>`:''}
 ${a.compare.length?`<details><summary>Compare records</summary>${a.compare.slice(0,10).map(id=>btn('compare:'+id,ic('compare',17)+esc(A[id].name),'spotbutton')).join('')}</details>`:''}
 <h3>Source</h3><p class="sourceCredit">${esc(a.credit||docs[0]?.archive||'Family records')}</p>
 ${docs.slice(0,1).map(t=>`<p class="sourceCredit">${esc(t.locator)}</p>${link(t.url,'Visit original source','darkLink')}`).join('')}
 ${docs.length>1?btn('source:'+a.sources.join(','),'All '+docs.length+' sources '+ic('right'),'darkLink'):''}
 ${a.people.length?btn('personArts:'+a.people[0],ic('photo')+'More for '+esc(personName(P[a.people[0]])),'darkLink'):''}
 </aside></div>`;
 light.focus({preventScroll:true});updateImages()
}
async function updateImages(){
 if(!lightState)return;
 const l=lightState, token=++imgToken;
 l.controls=[];l.images=[];
 await Promise.all([l.key,l.compare].map(async(k,i)=>{
  if(!k)return;
  const el=$(i?'#viewerB':'#viewerA'),a=A[k],sp=i?-1:l.spot;
  const v=sp>=0&&pictures[k]['z'+sp]?'z'+sp:'large';
  const m=pictures[k][v];
  el.innerHTML='<span class="imgwait" role="status">Opening image…</span>';
  try{
   const url=await pictureBlob(k,v,el,true);
   if(token!==imgToken||!url)return;
   const im=new Image();im.alt=a.name;im.draggable=false;const src=URL.createObjectURL(url);im.src=src;
   try{await im.decode()}finally{URL.revokeObjectURL(src)}
   if(token!==imgToken)return;
   el.replaceChildren(im);
   const box=sp>=0&&v==='large'?a.spots[sp].rect:null;
   const angle=(i?0:l.rotate)+(sp>=0?0:a.angle||0);
   let pos={z:1,x:0,y:0},sw=im.naturalWidth,sh=im.naturalHeight;
   const b=box?[box[0]*sw/a.iw,box[1]*sh/a.ih,box[2]*sw/a.iw,box[3]*sh/a.ih]:[0,0,sw,sh];
   function update(){
    const w=el.clientWidth,h=el.clientHeight,turned=(angle%180!==0),bx=turned?b[3]:b[2],by=turned?b[2]:b[3],s=Math.min((w-20)/bx,(h-20)/by)*pos.z;
    im.style.width=sw+'px';im.style.height=sh+'px';
    im.style.transform=`translate(${w/2+pos.x}px,${h/2+pos.y}px) rotate(${angle}deg) scale(${s}) translate(${-b[0]-b[2]/2}px,${-b[1]-b[3]/2}px)`;
    if(!i&&$('#picZoom'))$('#picZoom').textContent=pos.z===1?'Fit':Math.round(pos.z*100)+'%';
    el.style.cursor=pos.z>1?'grab':'zoom-in'
   }
   function scale(f,x=el.clientWidth/2,y=el.clientHeight/2){
    if(f===0)pos={z:1,x:0,y:0};else{
     const z=clamp(pos.z*f,.55,15),d=z/pos.z;
     pos.x=(x-el.clientWidth/2)*(1-d)+pos.x*d;pos.y=(y-el.clientHeight/2)*(1-d)+pos.y*d;pos.z=z
    }update()
   }
   update();l.controls[i]=scale;l.images[i]=update;
   if(!el.dataset.gesture){
    gesture(el,(dx,dy)=>el.pan?.(dx,dy),(z,x,y)=>el.zoom?.(z,x,y));el.dataset.gesture='1'
   }
   el.pan=(dx,dy)=>{pos.x+=dx;pos.y+=dy;update()};el.zoom=scale;
   el.onclick=e=>{if(Date.now()<blockUntil)return;const r=el.getBoundingClientRect();if(pos.z<1.7)scale(2.4,e.clientX-r.left,e.clientY-r.top);else scale(0)}
  }catch{
   if(token===imgToken)el.innerHTML=btn('retry','Couldn’t open the picture. Try again','darkAction')
  }
 }))
}
function spot(j){
 if(!lightState)return;
 let l=lightState;l.spot=+j;l.rotate=0;
 if(l.compare){l.compare='';drawLight();return}
 $$('.spotList .spotbutton',light).forEach((n,i)=>n.classList.toggle('active',i===+j));
 if($('#spotWhy'))$('#spotWhy').textContent=A[l.key].spots[j]?.why||'';
 updateImages()
}
function scaleImage(dir){lightState?.controls.forEach(f=>f?.(dir==='fit'?0:dir==='+'?1.32:1/1.32))}
async function saveImage(){
 if(!lightState)return;
 const k=lightState.key;
 try{saveFile(await pictureBlob(k,'large',null,true),safeName(A[k].name)+'-'+k+'.webp')}catch{notify('Image unavailable. Please try again.')}
}

;
// Index each normalized word once when the archive opens. A query only intersects
// the posting lists for its terms, then ranks the matching rows.
const rows=[],wordmap=new Map(),dictionary=[];
function put(kind,id,name,subtext,body,side,core='',part=-1){
 const title=fold(name),alias=fold(core),desc=fold(body||''),ix=rows.length;
 rows.push({kind,id,name,title,alias,subtext,side,part});
 for(const word of new Set((title+' '+alias+' '+desc+' '+fold(subtext)).split(' '))){
  if(!word)continue;
  if(!wordmap.has(word))wordmap.set(word,[]);
  wordmap.get(word).push(ix)
 }
}
function makeIndex(){
 for(const p of allP)put('person',p.id,p.name,[p.rel,p.span].filter(Boolean).join(' · '),[p.occupation,p.story,p.service,p.bplace,p.birth,p.death,p.burial,p.residence].join(' '),p.branch,fullnameIndex.get(p.id));
 for(const c of CH){
  put('chapter',c.id,c.title,c.place+' · '+c.date,c.year+' '+personText(c.people),c.branch);
  c.parts.forEach((p,j)=>{if(p.text)put('passage',c.id,c.title,plainText(p.text).slice(0,143),plainText(p.text),c.branch,'',j)})
 }
 for(const a of documents)put('art',a.id,a.name,[a.type,a.date,a.credit].filter(Boolean).join(' · '),artWords.get(a.id)+' '+(a.story||'')+' '+a.spots.map(p=>p.label+' '+p.why).join(' '),a.branch,personText(a.people));
 for(const v of EV)put('event',v.id,v.title,[v.date,v.text].join(' · '),v.text,v.branch,personText(v.people));
 for(const p of Object.values(PL))put('place',p.id,p.name,p.sub,p.summary,p.branch);
 for(const s of Object.values(S))put('src',s.id,s.title,s.archive,s.locator,'source',s.id);
 dictionary.push(...wordmap.keys());dictionary.sort()
}
let indexed=false;
function needIndex(){if(indexed)return;indexed=true;makeIndex()}
if(window.requestIdleCallback)window.requestIdleCallback(needIndex,{timeout:800});else setTimeout(needIndex,220);
function wordHits(prefix){
 let lo=0,hi=dictionary.length;
 while(lo<hi){let m=(lo+hi)>>1;if(dictionary[m]<prefix)lo=m+1;else hi=m}
 const out=new Set();
 for(let i=lo;i<dictionary.length&&dictionary[i].startsWith(prefix);i++){
  for(const id of wordmap.get(dictionary[i]))out.add(id)
 }
 return out
}
const resultTypes=[['all','All'],['person','People'],['art','Artifacts'],['chapter','Book'],['event','Events'],['place','Places'],['src','Sources']];
const labelsByType={person:'Person',art:'Artifact',chapter:'Chapter',passage:'Book',event:'Event',place:'Place',src:'Source'};
function lookup(query,type='all'){
 needIndex();
 const q=fold(query),words=splitWords(q);if(!words.length)return [];
 const sets=words.map(wordHits).sort((x,y)=>x.size-y.size),rank=[];
 for(const n of sets[0]){
  if(!sets.every(s=>s.has(n)))continue;
  const r=rows[n];
  if(type!=='all'&&(r.kind==='passage'?'chapter':r.kind)!==type)continue;
  if(r.side==='source'&&app.branch!=='both'&&edition.key==='both'&&!activeSourceIds().has(r.id))continue;
  if(r.side!=='source'&&app.branch!=='both'&&r.side!==app.branch&&r.side!=='both')continue;
  let score=r.kind==='person'?35:r.kind==='art'?12:r.kind==='chapter'?16:r.kind==='event'?9:2;
  if(r.kind==='person'&&P[r.id].short&&fold(P[r.id].short)===q)score+=260;
  if(r.title===q)score+=155;else if(r.title.startsWith(q))score+=100;else if(r.title.includes(q))score+=85;else if(hits(r.title,words))score+=62;
  if(r.alias.includes(q))score+=r.kind==='person'?120:10;
  else if(r.kind==='person'&&hits(r.alias,words))score+=94;
  if(r.kind==='passage')score-=15;
  rank.push({n,score})
 }
 rank.sort((a,b)=>b.score-a.score||a.n-b.n);
 const seen=new Set(),result=[];
 for(let p of rank){
  const row=rows[p.n];if(row.kind==='chapter'||row.kind==='passage'){
   if(seen.has(row.id))continue;seen.add(row.id)
  }result.push(row)
 }
 return result
}
const sideCache={};
function activeSourceIds(){return sideCache[app.branch]||(sideCache[app.branch]=new Set([...documents,...CH,...EV,...allP,...Object.values(PL)].filter(onSide).flatMap(v=>v.sources)))}
let searchType='all',job=0,lastSearch='';
function search(){
 closeLight();searchType='all';
 dialog('Search the archive',`<div class="searchRow">${ic('search',20)}<input type="search" id="searchterm" placeholder="Name, place, year or words in a record" aria-label="Search people and records"></div>
 <div id="types"></div><div id="found" class="resultset"></div>`,'searchDlg');
 const s=$('#searchterm');s.value=lastSearch;s.select();
 s.oninput=()=>{lastSearch=s.value;cancelAnimationFrame(job);job=requestAnimationFrame(()=>searchDraw())};
 s.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();cancelAnimationFrame(job);searchDraw();$('button', $('#found'))?.click()}else if(e.key==='ArrowDown'){e.preventDefault();$('button',$('#found'))?.focus()}};
 searchDraw()
}
function searchDraw(count=32){
 const el=$('#found');if(!el)return;
 $('#types').innerHTML=seg('scope',resultTypes,searchType);
 const q=$('#searchterm').value.trim();
 if(!q){
  const picks=unique([...edition.roots,...edition.people]).map(getP).filter(onSide);
  el.innerHTML='<h3>Start with a person</h3>'+picks.slice(0,9).map(p=>personRow(p.id)).join('');return
 }
 const t=performance.now(),matches=lookup(q,searchType);
 const snippet=r=>r.kind==='person'?seal(P[r.id]):r.kind==='art'?pic(r.id,'small','','searchpic'):ic(({event:'clock',chapter:'book',passage:'book',place:'pin',src:'file'})[r.kind]||'list',21);
 const hit=r=>btn((r.kind==='passage'?'chapter':r.kind)+':'+r.id+(r.part>=0?':'+r.part:''),snippet(r)+`<span><small>${labelsByType[r.kind]}</small><strong>${esc(r.name)}</strong><small>${esc(r.subtext.slice(0,141))}</small></span>${ic('right',14)}`,'rowline hit');
 el.innerHTML=`<div class="count" role="status">${matches.length.toLocaleString()} result${matches.length===1?'':'s'}${app.branch!=='both'?' · '+sideNames[app.branch]:''}</div>`+
 (matches.length?matches.slice(0,count).map(hit).join('')+(matches.length>count?btn('resultsMore:'+(count+32),'More results','neutral'):''):'<p>Try fewer words or a different spelling.</p>');
 if(count===32)el.scrollTop=0;
 performance.measure('Display search results',{start:t,end:performance.now()});performance.clearMarks()
}

;


function journalButton(){
 const j=data.journey;
 if(!j)return '';
 return btn('journal',ic('book',23)+'<span><strong>'+esc(j.label)+'</strong><small>'+esc(j.sub)+'</small></span>'+ic('right',19),'journalCard',j.label)
}
function oralLink(){
 const j=data.journey;
 if(!j||!S[j.audio])return '';
 return '<div class="voiceLink">'+link(S[j.audio].url,'Listen to the interview · 36:20','actionLink')+'</div>'
}
async function showJournal(save=false){
 const j=data.journey;
 if(!j)return;
 let area;
 if(!save){
  dialog('Interactive maps','<div class="journalStage"><p role="status">Opening the maps…</p></div>','journalBox');
  area=modal.querySelector('.journalStage')
 }else notify('Preparing the offline reader…');
 try{
  const bytes=await resources.image(j.token,j.name);
  if(bytes.byteLength!==j.size)throw Error('incomplete');
  if(save){
   saveFile(new Blob([bytes],{type:'text/html;charset=utf-8'}),j.filename);
   notify('The offline reader is ready to save.');return
  }
  if(!area.isConnected)return;
  const frame=document.createElement('iframe');
  frame.id='fieldReader';frame.title=j.label;frame.tabIndex=0;
  frame.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
  frame.referrerPolicy='no-referrer';frame.srcdoc=new TextDecoder().decode(bytes);
  area.replaceChildren(frame)
 }catch(e){
  if(save)notify('Could not save the reader. Please try again.');
  else if(area.isConnected)area.innerHTML='<p>Could not open the maps. '+btn('journal','Try again','neutral')+'</p>'
 }
}
window.addEventListener('message',e=>{
 const f=document.getElementById('fieldReader');
 if(f&&e.source===f.contentWindow&&e.data==='close-journal')closeModal(true)
});

function downloadMenu(el){
 const rows=(data.print?entry('download:pdf','book','Illustrated book · PDF'):'')+
  (data.journey&&onSide(P[data.journey.person])?entry('download:journal','book',data.journey.label+' · Offline'):'')+
  entry('download:ged','tree','Family tree · GEDCOM')+entry('download:people','people','People · CSV')+
  entry('download:timeline','clock','Timeline · CSV')+entry('download:artifacts','photo','Artifacts · CSV')+entry('download:sources','file','Source list · CSV');
 popAt(el,'<div class="menutitle">Save a copy</div><div class="cap">'+esc(edition.title)+' · Complete edition</div>'+rows)
}
function saveCSV(kind){
 const header={
  people:['Name','Relation','Other names','Born','Place','Died','Burial','Parents','Siblings','Spouse','Children','Work','Service','Homes','Story','Sources'],
  artifacts:['Title','Type','Date','People','Description','Credit','Source IDs'],
  timeline:['Date','Title','Story','People','Places','Source IDs'],
  sources:['ID','Source','Publisher or repository','Citation','Link']
 };
 const people=ks=>ks.map(k=>P[k].name).join(' | ');
 const records=kind==='people'?allP.slice().sort(byName).map(p=>[p.name,p.rel,p.aliases.join(' | '),p.birth,p.bplace,p.death,p.burial,people(p.parentsIds),people(p.siblingIds),people(p.spouses),people(p.childrenIds),p.occupation,p.service,p.residence,p.story,p.sources.join(' ')]):
  kind==='artifacts'?documents.map(a=>[a.name,a.type,a.date,people(a.people),a.caption,a.credit,a.sources.join(' ')]):
  kind==='timeline'?EV.map(e=>[e.date,e.title,e.text,people(e.people),e.places.map(k=>PL[k].name).join(' | '),e.sources.join(' ')]):
  Object.values(S).map(s=>[s.id,s.title,s.archive,s.locator,safeURL(s.url)]);
 const cell=t=>{let x=String(t??'');return '"'+(/^\s*[=+@-]/.test(x)?"'":'')+x.replace(/"/g,'""')+'"'};
 const txt=[header[kind],...records].map(row=>row.map(cell).join(',')).join('\r\n');
 saveFile(new Blob(['\ufeff'+txt+'\r\n'],{type:'text/csv;charset=utf-8'}),collectionName+'-'+kind+'.csv')
}
function genealogyFile(){
 const lines=['0 HEAD','1 SOUR FamilyArchive','1 GEDC','2 VERS 5.5.1','2 FORM LINEAGE-LINKED','1 CHAR UTF-8','1 SUBM @SUB1@','0 @SUB1@ SUBM','1 NAME Family Archive'];
 const seq=new Map(allP.map((p,i)=>[p.id,'@I'+(i+1)+'@'])),ids=new Map(Object.keys(S).map((k,i)=>[k,'@S'+(i+1)+'@']));
 function item(n,key,v){
  if(!v)return;
  const text=String(v).trim().replace(/\s+/g,' ').replace(/@/g,'@@');
  let a=Array.from(text);
  if(!a.length)return;
  lines.push(n+' '+key+' '+a.splice(0,88).join(''));
  while(a.length)lines.push((n+1)+' CONC '+a.splice(0,88).join(''))
 }
 function event(t,date,place){
  if(!date&&!place)return;
  lines.push('1 '+t);
  const d=String(date||'').match(/^(?:(?:About|c\.|Probably) )?(?:(?:(\d{1,2}) )?(January|February|March|April|May|June|July|August|September|October|November|December) )?(\d{4})$/i);
  if(d)item(2,'DATE',(/^(?:About|c\.|Probably)/i.test(date)?'ABT ':'')+[d[1],d[2]?.slice(0,3).toUpperCase(),d[3]].filter(Boolean).join(' '));
  else item(2,'NOTE',date);
  item(2,'PLAC',place)
 }
 for(const p of allP){
  lines.push('0 '+seq.get(p.id)+' INDI');item(1,'NAME',(p.given||p.name)+' /'+(p.surname||'')+'/');if(['M','F'].includes(p.sex))item(1,'SEX',p.sex);
  event('BIRT',p.birth,p.bplace);event('DEAT',p.death,'');event('BURI','',p.burial);
  item(1,'OCCU',p.occupation);item(1,'NOTE',p.story);item(1,'NOTE',p.service);item(1,'NOTE',p.marriage);
  if(p.lead)item(1,'NOTE','Research lead. '+p.rel+'.');
  if(p.leadParents?.length)item(1,'NOTE','Possible parents in the research tree. '+p.leadParents.map(k=>P[k].name).join(' and ')+'.');
  if(p.probable)item(1,'NOTE','Probable link in the family tree.');
  families.forEach((g,i)=>{
   if(g.kids.includes(p.id))lines.push('1 FAMC @F'+(i+1)+'@');
   if([g.father,g.mother].includes(p.id))lines.push('1 FAMS @F'+(i+1)+'@')
  });
  p.sources.forEach(k=>{if(ids.has(k))lines.push('1 SOUR '+ids.get(k))})
 }
 families.forEach((g,i)=>{
  lines.push('0 @F'+(i+1)+'@ FAM');if(g.father)lines.push('1 HUSB '+seq.get(g.father));if(g.mother)lines.push('1 WIFE '+seq.get(g.mother));
  g.kids.forEach(k=>lines.push('1 CHIL '+seq.get(k)))
 });
 for(const k of Object.keys(S)){
  const s=S[k];lines.push('0 '+ids.get(k)+' SOUR');item(1,'TITL',s.title);item(1,'PUBL',s.archive);item(1,'NOTE',s.locator);item(1,'NOTE',safeURL(s.url))
 }
 lines.push('0 TRLR');saveFile(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/plain;charset=utf-8'}),collectionName+'.ged')
}
let fetchingPaper=false;
async function download(which){
 if(which==='ged')return genealogyFile();
 if(which!=='pdf')return saveCSV(which);
 if(fetchingPaper||!data.print)return;
 fetchingPaper=true;
 try{
  notify('Opening the illustrated book…');let buf=await resources.pdf(data.print.path);
  if(buf.byteLength!==data.print.size)throw Error('size');
  saveFile(new Blob([buf],{type:'application/pdf'}),collectionName+'.pdf');notify('The book is ready to save.')
 }catch{notify('The book could not load. Please try again.')}finally{fetchingPaper=false}
}


;

const getZoom=()=>app.view==='tree'?app.zoom:app.mz;
const regionNames={chi:'Chicago',il:'Illinois',us:'United States',ie:'Ireland & Scotland',trl:'Tralee',ind:'Indiana',ocean:'Atlantic',de:'Germany & Luxembourg',pacific:'Pacific'};
const regionOrder=Object.keys(regionNames);
const viewIcons={tree:'tree',artifacts:'photo',timeline:'clock',places:'pin',summary:'book'};
const availableRegions=()=>regionOrder.filter(k=>['ocean','chi','il','us','ie'].includes(k)||Object.values(PL).some(p=>onSide(p)&&(p.scope===k||k==='trl'&&(p.id==='tralee'||geo?.[p.id])||k==='ind'&&p.lon>-87.5&&p.lon< -84.8&&p.lat<40.3&&p.lat>37.77)));
const rootBySide=()=>app.branch===edition.key?edition.roots:app.branch==='murphy'?['A-6','A-7']:['A-2'];
function controls(){
 let t='',mode=app.view;
 if(mode==='tree'){
  const show=app.gens-Number(pairRoot()),label=show+' generation'+(show===1?'':'s');
  t=(app.chart!=='people'&&limit>2?pill('generations','layers',label):'')+pill('charts',app.chart==='pedigree'?'tree':app.chart,modes[app.chart]);
  if(app.chart!=='people')t+=zoom(app.zoom)+circle('fit','full','Fit tree','tool')
 }else if(mode==='places')t=pill('period','calendar',period()[1])+zoom(app.mz)+circle('fit','full','Fit region','tool');
 else if(mode==='summary'){
  const list=activeChapters(),i=list.indexOf(activeChapter());
  t='<div class="tool turning">'+btn('turn:-1',ic('left'),'','Previous chapter',i<=0?'disabled':'')+btn('contents',(i+1)+' / '+list.length,'','Contents')+btn('turn:1',ic('right'),'','Next chapter',i>=list.length-1?'disabled':'')+'</div>'+pill('textSize','', 'Aa',false)
 }else if(mode==='timeline')t=pill('period','calendar',period()[1]);
 if(['summary','artifacts','timeline'].includes(mode))t+=pill('save','downfile','Download');
 $('#controls').innerHTML=t;const countButton=$('[data-do="generations"]');if(countButton)countButton.dataset.count=app.gens-Number(pairRoot())
}
function drawNav(){
 room.dataset.view=app.view;room.dataset.chart=app.chart;
 const family=btn('menu','Family Tree '+ic('down',13),'tool title','Family Tree menu');
 const toggle=edition.key==='both'?btn('branches','<i class="bTag '+app.branch+'"></i>'+esc(sideNames[app.branch])+ic('down',13),'tool sideToggle','Choose a family side'):'';
 let center='';
 if(app.view==='artifacts')center=seg('gallery',[['cards','Gallery'],['index','List']],app.gallery);
 if(app.view==='timeline')center=seg('stories',[['story','Stories'],['all','All events']],app.stories);
 if(app.view==='places')center=pill('regions','map',regionNames[app.region])+pill('locations','list','Find a place',false);
 if(app.view==='summary')center=pill('contents','list','Contents',false);
 const searchButton=btn('search',ic('search',18)+'<span>Search</span><span class="shortcut">'+(/Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl')+' K</span>','tool find','Search the archive');
 const saveButton=circle('save','downfile','Download','tool');
 bar.innerHTML='<div class="stack">'+family+toggle+'</div>'+(center?'<div class="stack centered">'+center+'</div>':'')+'<div class="stack rightTools">'+searchButton+saveButton+'</div>';
 $('#navigation').innerHTML=views.map(v=>btn('view:'+v,ic(viewIcons[v],17)+'<span>'+names[v]+'</span>',v===app.view?'on':'','',v===app.view?'aria-current="page"':'')).join('');
 controls()
}
function setView(v,force=false){
 if(!views.includes(v))return;
 hidePop();closeModal();closeLight();closeSide();$('#hint').hidden=true;
 if(v===app.view&&!force){
  const box=$('.scroll',view);if(box)box.scrollTo({top:0});else fitView();
  return
 }
 app.view=v;drawNav();view.focus({preventScroll:true});
 if(v==='tree')drawTree();else if(v==='artifacts')drawGallery();else if(v==='timeline')drawTimeline();else if(v==='places')mapView();else drawBook()
}
function setBranch(k){
 if(edition.key!=='both'||!(k in sideNames))return;
 app.branch=k;app.person=app.q=app.chapter=lastSearch='';app.kind='all';app.epoch='all';app.region='chi';app.mz=1;app.mc=null;
 resetTree(rootBySide());setView(app.view,true)
}
function fitView(){
 if(app.view==='tree'&&app.chart!=='people'){app.tx=app.ty=0;app.zoom=1;setTree();updatePercent()}
 else if(app.view==='places'){app.mz=1;app.mc=null;mapView();updatePercent()}
}
function doZoom(k){
 if(k==='fit')return fitView();
 const newZoom=getZoom()*(k==='+'?1.26:1/1.26);
 if(app.view==='tree')treeZoom(newZoom);else if(app.view==='places')mapZoom(newZoom);
 updatePercent()
}
function menu(n){
 const options=entry('chart:people','people','Browse all people')+entry('view:artifacts','photo','Family artifacts')+entry('contents','book','Book contents')+entry('locations','pin','Find a place');
 popAt(n,'<div class="menutitle">'+esc(edition.title)+'</div>'+options+'<hr>'+entry('help','info','How to use this archive')+entry('lock','close','Lock archive'))
}
function help(){
 const roots=edition.roots.map(k=>personName(P[k])).join(' and ');
 showSide('help','start','<div class="eyeline">'+esc(edition.title)+'</div><h2>Reading the archive</h2><div class="explain"><p>Start with '+esc(roots)+'. Select any name in the chart to see records, family members and stories. Drag the tree to move it. Use the plus and minus buttons to zoom.</p><p>The fan traces parents outward. Every chart includes leads. A fine dashed line marks a probable link. A cream panel with a dark dashed edge and an italic name marks a research lead. Select it to see the records. An open circle marks a missing parent.</p><p>Choose People to see siblings, spouses and other relatives. In Artifacts, select Family member and type any part of a name. Select a photograph to read its caption and follow links to the book.</p><p>Choose Summary to read in date order. Each raised number opens the sources for a passage. Use Aa to change the type size.</p><p>Use the download arrow to keep a copy. Lock archive closes the book on this device. Saved files and personal notes stay on the device.</p></div>'+btn('homeTree',ic('tree')+'Open the tree','mainAction'))
}
function mapkey(){
 showSide('map','about','<h2>Reading the map</h2><div class="explain"><p>Choose a numbered circle to see the places grouped there. Each number counts events, or records where there are no separate events. A pale circle marks historical context.</p><p>Many positions mark a neighborhood, town or county. Use Find a place to go to a named location. Use All years to see a particular period.</p><h3>Map sources</h3><p>'+[
 link('https://www.naturalearthdata.com/','Natural Earth'),link('https://data.cityofchicago.org/','City of Chicago'),link('https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html','U.S. Census Bureau, TIGER/Line'),link('https://www.townlands.ie/','Townlands.ie'),link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors, ODbL')].join('<br>')+'</p></div>')
}
function choice(n,cmd,options,selected,icon){
 popAt(n,options.map(([k,t])=>entry(cmd+':'+k,icon,t,String(k)===String(selected))).join(''))
}
function turn(n){
 const list=activeChapters(),i=list.indexOf(activeChapter());if(list[i+n])goChapter(list[i+n].id)
}
let fontSetting='regular';
try{fontSetting=localStorage.getItem('bookType')||fontSetting}catch{}
room.dataset.size=fontSetting;
function clickRoute(n){
 const [cmd,k,l]=n.dataset.do.split(':'),same=pop.owner===n;
 if(!pop.hidden){hidePop();if(same)return}
 if(['person','event','place','src','source','locate','showTree'].includes(cmd)){closeModal();closeLight()}
 switch(cmd){
  case 'view':return setView(k);
  case 'menu':return menu(n);
  case 'help':case 'treeHelp':return help();
  case 'lock':location.reload();return;
  case 'save':return downloadMenu(n);
  case 'journal':return showJournal();
  case 'download':return k==='journal'?showJournal(true):download(k);
  case 'branches':return choice(n,'branch',Object.entries(sideNames),app.branch,'tree');
  case 'branch':return setBranch(k);
  case 'person':return profile(k);
  case 'tab':return profile(k,l,true);
  case 'memo':
   try{localStorage.setItem('familynote:'+edition.key+':'+k,$('#memo').value);notify('Note saved on this device.')}catch{notify('This browser could not save the note.')}return;
  case 'place':return drawPlace(k);
  case 'event':return drawEvent(k);
  case 'source':case 'src':return showSources(k.split(','));
  case 'art':return openLight(k,l);
  case 'backside':pages.pop();return showPage();
  case 'exitDlg':return closeModal(true);
  case 'closeSide':return closeSide(true);
  case 'personArts':case 'pick':return choosePerson(k==='all'?'':k);
  case 'choose':return personPicker();
  case 'moreArts':return moreArts();
  case 'clearArts':return choosePerson('');
  case 'gallery':app.gallery=k;return setView('artifacts',true);
  case 'scope':searchType=k;return searchDraw();
  case 'search':return search();
  case 'resultsMore':return searchDraw(+k);
  case 'contents':return contents();
  case 'turn':return turn(+k);
  case 'chapter':return goChapter(k,l);
  case 'textSize':return choice(n,'size',[['regular','Standard type'],['large','Large type'],['largest','Extra large type']],fontSetting,'book');
  case 'size':room.dataset.size=fontSetting=k;try{localStorage.setItem('bookType',k)}catch{}return;
  case 'showTree':return showTree(k);
  case 'homeTree':resetTree(rootBySide());app.chart=limit<=2?'pedigree':'fan';return setView('tree',true);
  case 'charts':return choice(n,'chart',Object.entries(modes).filter(([k])=>k!=='fan'||limit>1),app.chart,'tree');
  case 'chart':app.chart=k;app.tx=app.ty=0;app.zoom=1;return setView('tree',true);
  case 'fold':if(app.collapsed.has(k))app.collapsed.delete(k);else app.collapsed.add(k);return drawTree();
  case 'generations':return choice(n,'gens',Array.from({length:Math.max(0,limit-1)},(_,i)=>[i+2,(i+2-Number(pairRoot()))+' generation'+(pairRoot()&&i===0?'':'s')]),app.gens,'layers');
  case 'gens':app.gens=+k;app.tx=app.ty=0;app.zoom=1;return setView('tree',true);
  case 'zoom':return doZoom(k);
  case 'fit':return fitView();
  case 'stories':app.stories=k;return setView('timeline',true);
  case 'period':return choice(n,'epoch',allPeriods,app.epoch,'calendar');
  case 'epoch':app.epoch=k;return setView(app.view,true);
  case 'mapkey':return mapkey();
  case 'pin':return pickPin(+k);
  case 'cluster':return expandCluster(+k);
  case 'locations':return openLocations();
  case 'locate':return plot(k);
  case 'regions':return choice(n,'region',availableRegions().map(r=>[r,regionNames[r]]),app.region,'map');
  case 'mapclear':app.epoch='all';
  case 'region':app.region=k||'ocean';app.mz=1;app.mc=null;return setView('places',true);
  case 'retry':return updateImages();
  case 'exitLight':return closeLight();
  case 'imgZoom':return scaleImage(k);
  case 'spot':return spot(k);
  case 'saveImg':return saveImage();
  case 'compare':lightState.compare=k==='off'?'':k;lightState.spot=-1;return drawLight();
  case 'toggleInfo':lightState.showInfo=!lightState.showInfo;light.className=lightState.showInfo?'info':'only';lightState.images.forEach(fn=>fn?.());return;
  case 'rotate':lightState.rotate=(lightState.rotate+90)%360;return updateImages();
  case 'move':return moveLight(+k);
  case 'fitImage':return spot(-1)
 }
}
function trap(e,node){
 const els=$$('button:not(:disabled),a[href],input,select,textarea,summary,[tabindex="0"]',node).filter(el=>el.getClientRects().length);
 if(!els.length)return;
 const first=els[0],last=els.at(-1);
 if(!els.includes(document.activeElement)||document.activeElement===(e.shiftKey?first:last)){e.preventDefault();(e.shiftKey?last:first).focus()}
}
document.addEventListener('click',e=>{
 if(e.target===modal)return closeModal(true);
 const n=e.target.closest('[data-do]');
 if(!n){if(!pop.contains(e.target))hidePop();return}
 if(n.closest('#treeSvg,.mapstage')&&Date.now()<blockUntil)return;
 clickRoute(n)
});
document.addEventListener('keydown',e=>{
 let k=e.key,t=e.target;
 if(k==='Escape'){
  e.preventDefault();
  if(!pop.hidden)hidePop(true);else if(!modal.hidden)closeModal(true);else if(!light.hidden)closeLight();else if(!side.hidden)closeSide(true);
  return
 }
 if(k==='Tab'){
  const box=!pop.hidden?pop:!modal.hidden?modal:!light.hidden?light:!side.hidden&&room.inert?side:null;
  if(box)trap(e,box);return
 }
 if((e.ctrlKey||e.metaKey)&&k.toLowerCase()==='k'){e.preventDefault();return search()}
 if(tagNameIsText(t)||e.ctrlKey||e.altKey||e.metaKey)return;
 if(!pop.hidden){
  if(k==='ArrowUp'||k==='ArrowDown'){
   const ns=$$('button',pop),pos=ns.indexOf(t);e.preventDefault();ns[(pos+ns.length+(k==='ArrowUp'?-1:1))%ns.length]?.focus()
  }return
 }
 if(!modal.hidden)return;
 if(!light.hidden){
  if(k==='ArrowRight'||k==='ArrowLeft'){e.preventDefault();moveLight(k==='ArrowLeft'?-1:1)}
  if(['+','=','-','0'].includes(k))scaleImage(k==='0'?'fit':k==='-'?'-':'+');return
 }
 if((k==='Enter'||k===' ')&&t.matches('svg [role="button"]')){e.preventDefault();return clickRoute(t)}
 if(!side.hidden)return;
 if(k==='/'){e.preventDefault();return search()}
 if(app.view==='summary'&&['ArrowRight','ArrowLeft'].includes(k)){e.preventDefault();turn(k==='ArrowRight'?1:-1)}
 if((app.view==='tree'||app.view==='places')&&['+','=','-','0'].includes(k))doZoom(k==='0'?'fit':k==='-'?'-':'+')
});
const tagNameIsText=t=>t.matches('input,select,textarea,[contenteditable]');
let resizeTimer;
window.addEventListener('resize',()=>{
 syncLayer();hidePop();if(!light.hidden)lightState.images.forEach(fn=>fn?.());
 clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{
  if(app.view==='tree'&&app.chart!=='people')drawTree();
  if(app.view==='places')mapView()
 },125)
});
resetTree();setView('tree',true);
document.fonts.ready.then(()=>{if(app.view==='tree'&&app.chart!=='people')drawTree()});


};

'use strict';
(() => {
const $ = s => document.querySelector(s);
const status = $('#status');
const encode = new TextEncoder();
function say(message,bad=false){
  status.textContent=message;
  status.classList.toggle('bad',bad);
}
async function openPacket(key,id,revision=''){
  if(!/^(library|[a-f0-9]{30})$/.test(id))throw Error('Invalid resource');
  if(revision&&!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid edition');
  const path=revision?'https://raw.githubusercontent.com/Seanmgard/Family-Tree/'+revision+'/':'v1/';
  const response=await fetch(path+id+'.bin',{credentials:'omit',referrerPolicy:'no-referrer',cache:id==='library'?'no-cache':'default'});
  if(!response.ok)throw Error('File unavailable');
  const input=new Uint8Array(await response.arrayBuffer());
  return new Uint8Array(await crypto.subtle.decrypt(
    {name:'AES-GCM',iv:input.subarray(0,12),additionalData:encode.encode(id),tagLength:128},key,input.subarray(12)
  ));
}
let running=false;
async function unlock(value){
  let code=value.trim().split('#key=').pop().replace(/^#/, '').trim();
  if(!code||running)return;
  if(!/^[A-Za-z0-9_-]{43}$/.test(code)){say('Paste the full invitation link, including its key.',true);return}
  if(!crypto.subtle||!window.DecompressionStream){say('Use a current browser over a secure HTTPS connection.',true);return}
  running=true;
  $('#start').disabled=true;
  say('Opening the archive…');
  try {
    const bytes=Uint8Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')+'='),x=>x.charCodeAt(0));
    const key=await crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['decrypt']);
    bytes.fill(0);
    const compressed=await openPacket(key,'library');
    const payload=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    if(!payload.media||!payload.documents||!payload.tail)throw Error('Missing archive');
    const frame=document.createElement('iframe');
    frame.title='Interactive family archive';
    frame.allow='fullscreen';
    frame.referrerPolicy='no-referrer';
    const remote=new Set(payload.additional||[]);
    const allowed=new Set([...payload.blocks,...Object.values(payload.documents).flatMap(v=>v.chunks)]);
    const cache=new Map();
    Object.defineProperty(window,'openFamilyResource',{value:id=>{
      if(!allowed.has(id))throw Error('Not part of this edition');
      if(cache.has(id))return cache.get(id);
      const f=openPacket(key,id,remote.has(id)?payload.mediaRevision:"").catch(err=>{cache.delete(id);throw err});
      if(cache.size>24)cache.delete(cache.keys().next().value);
      cache.set(id,f);return f;
    }});
    const tail=payload.tail
      .replace("const imguri=(k,v='small')=>'data:image/webp;base64,'+(pictures[k]?.[v]||pictures[k]?.small||'');",
          'const assetBlocks='+JSON.stringify(payload.blocks)+';'+renderImages.toString()+';const imguri=renderImages();')
      .replace("let a=exportFiles?.[k];if(!a)return;","let a=exportFiles?.[k];if(!a)return; if(a.chunks){fetchDownload(a,downloads[k][2]);return}")
      .replace('let exportFiles;',fetchDownload.toString()+';let exportFiles;');
    frame.srcdoc=payload.head+JSON.stringify(payload.media)+payload.middle+JSON.stringify(payload.documents)+tail;
    $('#code').value='';
    document.body.appendChild(frame);
    $('main').remove();
    window.addEventListener('hashchange',()=>location.reload());
  } catch(e){
    running=false;
    $('#start').disabled=false;
    if(e.name==='OperationError')say('This key did not open the archive. Check the private link.',true);
    else say('The archive could not load. Check the connection and try again.',true);
  }
}
// This function runs inside the decrypted archive frame. Image rectangles
// retain their aspect ratio while the corresponding page loads.
function renderImages(){
  const urls=new Map();
  const blank='data:image/svg+xml,';
  const img=(k,v='small')=>{
    const a=pictures[k]?.[v]||pictures[k]?.small;
    if(!a)return '';
    const [block,offset,size,w,h]=a;
    const ref=block+'-'+offset+'-'+size;
    return urls.get(ref)||blank+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"></svg>')+'#p'+ref;
  };
  const io=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      const el=entry.target;
      io.unobserve(el);
      const orig=el.getAttribute('src');
      if(!orig?.startsWith(blank))continue;
      const ref=orig.split('#p')[1];if(!ref)continue;
      const [idx,start,n]=ref.split('-').map(Number);
      if(urls.has(ref)){el.src=urls.get(ref);continue}
      parent.openFamilyResource(assetBlocks[idx]).then(buf=>{
        if(!urls.has(ref))urls.set(ref,URL.createObjectURL(new Blob([buf.subarray(start,start+n)],{type:'image/webp'})));
        if(el.getAttribute('src')===orig)el.src=urls.get(ref);
      }).catch(()=>{if(el.isConnected){el.alt='Could not load image. Reopen to retry.';el.title=el.alt}});
    }
  },{rootMargin:'350px'});
  function watch(node,add){
    if(node.nodeType!==1)return;
    const observe=el=>{if(!add)io.unobserve(el);else if(el.getAttribute('src')?.startsWith(blank))io.observe(el)};
    if(node.localName==='img')observe(node);else node.querySelectorAll('img').forEach(observe);
  }
  new MutationObserver(batch=>{for(const m of batch){
    if(m.type==='attributes')watch(m.target,true);
    else{m.removedNodes.forEach(node=>watch(node,false));m.addedNodes.forEach(node=>watch(node,true))}
  }}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
  return img;
}
async function fetchDownload(a,mime){
  try{
    const parts=[];
    for(const [i,ref] of a.chunks.entries()){
      notify('Opening '+a.filename+' · '+(i+1)+' / '+a.chunks.length);
      parts.push(await parent.openFamilyResource(ref));
    }
    // A document may reuse a scan that also appears in another volume.
    // These slices preserve the complete original file, including internal links.
    const content=a.ranges?a.ranges.map(([i,start,n])=>{
      const part=parts[i];
      if(!part||start<0||n<1||start+n>part.byteLength)throw Error('Invalid page data');
      return part.subarray(start,start+n);
    }):parts;
    const b=new Blob(content,{type:mime});
    if(b.size!==a.size)throw Error('Incomplete file');
    saveFile(b,mime,a.filename);notify('Download ready');
  }catch{notify('Unable to open this document. Please try again.')}
}
$('#entry').addEventListener('submit',e=>{e.preventDefault();unlock($('#code').value)});
window.addEventListener('hashchange',()=>{if(!running&&location.hash.startsWith('#key='))unlock(location.hash)});
if(location.hash.startsWith('#key='))unlock(location.hash);
})();

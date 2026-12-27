'use strict';
const $=id=>document.getElementById(id);
for(let i=0;i<32;i++){
 const line=document.createElementNS('http://www.w3.org/2000/svg','path');
 line.setAttribute('d','M'+(600-i*12)+' -15 C'+(240-i*11)+' 120 '+(830-i*10)+' 110 '+(540-i*12)+' 230 S'+(510-i*17)+' 325 '+(440-i*12)+' 410');
 line.setAttribute('stroke','#a6ca9a');line.setAttribute('stroke-width','.8');$('map').append(line);
}
const cfg=window.STRATA||{};
const local=cfg.local===true && location.origin==='http://127.0.0.1:8765';
const online=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.project)&&/^sb_publishable_[a-zA-Z0-9_-]+$/.test(cfg.publishable);
const states={Active:'Compare these details with the printed copy. An active ID alone cannot prove that a document is unchanged.',Revoked:'The issuer revoked this record. Do not accept this certificate.',Expired:'The validity period has ended. Do not accept this certificate.',Pending:'The issue time is in the future. Check again later.'};
let current=null,requestNo=0,objectURL,expiryTimer;
function note(text,error=false){$('note').className=error?'error':'';$('note').textContent=text}
function reset(){
 requestNo++;current=null;clearTimeout(expiryTimer);
 if(objectURL)URL.revokeObjectURL(objectURL);
 $('transport').replaceChildren();$('vehicle').replaceChildren();$('result').hidden=true;$('download').replaceChildren();$('match').textContent='';$('code').value='';$('file').value='';
 $('unlock').querySelector('button').disabled=false;
}
function format(date){return new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(date))+' IST'}
async function rpc(id,code=''){
 const headers={'Content-Type':'application/json'};
 if(local)headers['X-Strata']='1';else headers.apikey=cfg.publishable;
 const r=await fetch(local?'/check':cfg.project+'/rest/v1/rpc/strata_check',{
  method:'POST',headers,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
  body:JSON.stringify({record_id:id,access_code:code}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error();
 const raw=await r.text();
 if(r.status===204||raw.trim()===''||raw.trim()==='null')return null;
 const data=JSON.parse(raw);
 if(data.id!==id||!Object.hasOwn(states,data.status)||!/^[0-9a-f]{64}$/.test(data.pdf_hash))throw Error();
 return data;
}
function populate(r,f){
 const protectedValue=f?'—':'Protected';
 const fields=f||{};
 function table(id,items){
  const body=$(id);body.replaceChildren();
  let tr;
  items.forEach(([label,value],i)=>{
   if(i%2===0)tr=body.insertRow();
   const key=tr.insertCell(),cell=tr.insertCell();
   key.textContent=(i+1)+'. '+label+':';
   cell.textContent=value||protectedValue;
   if(!value)cell.className='private';
  });
 }
 table('transport',[
  ['Test Certificate ID',r.id],['Licensee Id',fields.license],
  ['Name of Licensee',fields.name],['Mobile Number Of Licensee',fields.phone],
  ['Destination District',r.district],['Licensee Details [Address, Village, (Gata/Khand), Area]',fields.address],
  ['Tehsil Of License',fields.tehsil],['District Of License',fields.district],
  ['Quantity Transported',r.quantity],['Name Of Mineral',r.mineral],
  ['Loading From',fields.loading],['Destination (Delivery Address)',fields.destination],
  ['Distance (Approx)',fields.distance && fields.distance+' K.M.'],['Traveling Duration',fields.duration && fields.duration+' Hr (Approx)'],
  ['Certificate Generated On',format(r.issued_at)],['Certificate Expiry',format(r.expires_at)],
  ['Selling Price (Rs per unit)',fields.price],['Serial Number',fields.serial]]);
 table('vehicle',[['Registration Number',fields.reg||'•••• '+r.vehicle],['Name Of Driver',fields.driver],
  ['Gross Vehicle Weight in Tonne','—'],['Carrying capacity of vehicle in Tonne','—'],['Mobile Number Of Driver',fields.driverPhone]]);
 $('validity').textContent='Test record · '+r.status+' · Expiry '+format(r.expires_at);
}
function display(r){
 populate(r);
 $('badge').textContent=r.status;$('badge').className=r.status==='Active'?'active':'';
 $('explain').textContent=states[r.status];$('checked').textContent='Checked '+format(Date.now())+' · Check again for the latest status.';
 $('unlock').hidden=r.status!=='Active';$('result').hidden=false;current=r;
 if(r.status==='Active'||r.status==='Pending'){
  const remaining=Date.parse(r.status==='Active'?r.expires_at:r.issued_at)-Date.now();
  expiryTimer=setTimeout(()=>{reset();note('Check the status again for a fresh result.')},Math.max(1000,Math.min(300000,remaining)));
 }
}
function clean(value){return value.replace(/[\s-]/g,'').toUpperCase()}
async function lookup(){
 reset();const seq=requestNo,id=clean($('key').value);
 if(!/^[A-F0-9]{24}$/.test(id))return note('Enter all 24 characters of the Strata ID using 0–9 and A–F.',true);
 if(!local&&!online)return note('Registry not connected. The site owner needs to configure the project and publishable key.',true);
 $('key').value=id;history.replaceState(null,'','#'+id);note('Checking the registry…');
 try{
  const r=await rpc(id);if(seq!==requestNo)return;
  if(!r)return note('No record found for this ID. Check the characters on your copy.',true);
  display(r);note('Record found. Review its status below.');
 }catch{if(seq===requestNo){reset();note('Cannot reach the registry. No status could be confirmed. Please try again.',true)}}
}
async function hash(bytes){
 const data=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(data),v=>v.toString(16).padStart(2,'0')).join('');
}
$('file').onchange=async()=>{
 const f=$('file').files[0],r=current,output=$('match');output.className='';output.textContent='';
 if(!r||!f)return;if(f.size>12000000){output.textContent='Choose a PDF under 12 MB.';return}
 try{
  const same=await hash(await f.arrayBuffer())===r.pdf_hash;
  if(r!==current||f!==$('file').files[0])return;
  output.className=same?'':'bad';output.textContent=same?'Exact file match. Record status is '+r.status.toLowerCase()+'.':'File differs from the saved PDF.';
 }catch{output.textContent='Unable to compare this file.'}
};
$('unlock').onsubmit=async e=>{
 e.preventDefault();const r=current,code=clean($('code').value),out=$('download'),b=e.target.querySelector('button');
 if(!r)return;out.className='bad';out.replaceChildren();
 if(!/^[A-F0-9]{16}$/.test(code)){out.textContent='Enter the separate 16-character PDF code.';return}
 b.disabled=true;out.textContent='Checking access…';
 try{
  const record=await rpc(r.id,code);
  if(current!==r)return;
  if(!record||record.status!=='Active'){await lookup();return}
  if(!record.pdf_data){out.textContent='PDF code incorrect or access unavailable.';return}
  const bytes=Uint8Array.from(atob(record.pdf_data),c=>c.charCodeAt(0));
  if(await hash(bytes)!==r.pdf_hash)throw Error();
  if(current!==r)return;
  if(record.fields)populate(record,record.fields);
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const a=document.createElement('a');a.href=objectURL;a.textContent='Open saved PDF ↗';a.target='_blank';a.rel='noopener noreferrer';
  const dl=document.createElement('a');dl.href=objectURL;dl.download='Test-'+r.id+'.pdf';dl.textContent='Download';
  out.className='';out.replaceChildren(a,'  ·  ',dl);if(record.fields){const up=document.createElement('a');up.href='#';up.textContent='Show details';up.onclick=e=>{e.preventDefault();window.scrollTo(0,0)};out.append('  ·  ',up)};$('code').value='';
 }catch{if(current===r)out.textContent='Unable to confirm the file. Check status and try again.'}
 finally{if(current===r)b.disabled=false}
};
$('lookup').onsubmit=e=>{e.preventDefault();lookup()};
$('key').oninput=()=>{reset();history.replaceState(null,'',location.pathname);note('Enter the complete ID to check its status.')};
function fromQR(){reset();$('key').value=location.hash.slice(1);if($('key').value)lookup();else if(!local&&!online)note('Registry not connected. Ask the site owner to finish setup.',true)}
window.addEventListener('hashchange',fromQR);
window.addEventListener('pageshow',e=>{if(e.persisted)fromQR()});
fromQR();

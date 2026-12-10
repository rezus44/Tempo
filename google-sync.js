/* Tempo V3.4: Google event color preservation. Tokens only in memory. */
let googleToken = null;
let googleTokenClient = null;
let googleCalendars = [];
let googleColors = null;
const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';
const G_MAP_KEY = 'tempo-google-links-v3';
const G_CAL_KEY = 'tempo-google-calendar-v3';
const G_CLIENT_KEY = 'tempo-google-client-v3';
let googleLinks = JSON.parse(localStorage.getItem(G_MAP_KEY) || '{}');
function gStatus(s){document.getElementById('googleStatus').textContent=s;}
function saveGoogleLinks(){localStorage.setItem(G_MAP_KEY,JSON.stringify(googleLinks));}
function googleReady(){return !!(window.google && google.accounts && google.accounts.oauth2);}
const TEMPO_TEST_CALENDAR='7cbb839561ce87e6b9685ae546d6fb1d609cb2523437f5f5ce78db0474a6fd96@group.calendar.google.com';
let googleExpires=0,refreshInFlight=null,googleGeneration=0;
async function acceptGoogleToken(result,generation){if(generation!==googleGeneration)throw Error('Connexion annulée');if(!result.access_token)throw Error('Jeton Google absent');googleToken=result.access_token;googleExpires=Date.now()+Number(result.expires_in||3600)*1000;}
async function refreshGoogle(){if(!refreshInFlight){const generation=googleGeneration;refreshInFlight=(async()=>{await acceptGoogleToken(await window.tempoGoogleCall({action:'refresh'}),generation)})().finally(()=>refreshInFlight=null)}return refreshInFlight;}
function connectGoogle(){
 if(!window.tempoGoogleCall||!window.tempoGoogleLoggedIn?.())return gStatus('Connecte d’abord ton compte Tempo.');
 if(!googleReady())return gStatus('Bibliothèque Google indisponible.');
 const clientId='210183003682-n1mkgqu3i5enpt47rkpmi780o16i1162.apps.googleusercontent.com';
 const generation=++googleGeneration;
 try{googleTokenClient=google.accounts.oauth2.initCodeClient({client_id:clientId,scope:GOOGLE_SCOPE,ux_mode:'popup',callback:async response=>{try{if(response.error||!response.code)throw Error(response.error||'Code absent');await acceptGoogleToken(await window.tempoGoogleCall({action:'exchange',code:response.code}),generation);await loadGoogleCalendars();gStatus('Google connecté durablement. Agenda de test uniquement.');await autoGoogleRead();}catch(e){gStatus(e.message)}}});googleTokenClient.requestCode()}catch(e){gStatus(e.message)}
}
let autoBusy=false,lastAuto=0;
async function autoGoogleRead(){
 if(autoBusy||!window.tempoGoogleLoggedIn?.()||document.hidden||!navigator.onLine||Date.now()-lastAuto<3000)return;
 autoBusy=true;lastAuto=Date.now();
 try{if(!googleToken||Date.now()>googleExpires-60000)await refreshGoogle();await loadGoogleCalendars();if(!googleCalendars.length)return;await syncGoogle();}catch(e){gStatus('Google : '+e.message)}finally{autoBusy=false}
}
window.tempoGoogleResume=autoGoogleRead;
window.addEventListener('focus',autoGoogleRead);window.addEventListener('pageshow',autoGoogleRead);window.addEventListener('online',autoGoogleRead);document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoGoogleRead()});
window.tempoGoogleClear=()=>{googleGeneration++;googleToken=null;googleExpires=0;googleCalendars=[];document.getElementById('googleCalendar').replaceChildren();gStatus('Compte Tempo déconnecté');};
async function gFetch(path,opts={}){
 if(!googleToken||Date.now()>googleExpires-60000)await refreshGoogle();
 const r=await fetch('https://www.googleapis.com/calendar/v3'+path,{...opts,headers:{Authorization:'Bearer '+googleToken,'Content-Type':'application/json',...(opts.headers||{})}});
 if(r.status===401){googleToken=null;throw Error('Session Google expirée. Reconnecte-toi.');}
 const body=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(body.error?.message||'Erreur Google '+r.status);
 return body;
}
async function loadGoogleCalendars(){
 try{
  const result=await gFetch('/users/me/calendarList?maxResults=250');
  googleCalendars=(result.items||[]).filter(c=>['owner','writer'].includes(c.accessRole)&&c.id===TEMPO_TEST_CALENDAR);
  const select=document.getElementById('googleCalendar');
  select.replaceChildren();
  for(const c of googleCalendars){const opt=document.createElement('option');opt.value=c.id;opt.textContent=c.summary+(c.primary?' (principal)':'');select.appendChild(opt);}
  select.value=googleCalendars.some(c=>c.id===localStorage.getItem(G_CAL_KEY))?localStorage.getItem(G_CAL_KEY):googleCalendars[0]?.id||'';
  try { googleColors=await gFetch('/colors'); } catch(e) { googleColors=null; }
  gStatus(googleCalendars.length+' calendrier(s) modifiable(s) trouvé(s). Sélectionne un calendrier, puis lance la synchronisation.');
 }catch(e){gStatus('Impossible de charger les calendriers : '+e.message);}
}
function googleEventFromItem(i){
 const cat=getCategory(i);
 if(i.allDay && i.endDateExclusive){return {summary:i.title,description:(i.notes||'')+'\n\n[Tempo ID: '+i.id+']',start:{date:i.date},end:{date:i.endDateExclusive},colorId:i.googleOriginalColorId||cat.googleColorId||closestGoogle(cat.color)};}
 const start=new Date(i.date+'T'+i.start+':00');
 const end=new Date(start.getTime()+Number(i.duration)*60000);
 return {summary:i.title,description:(i.notes||'')+'\n\n[Tempo ID: '+i.id+']',start:{dateTime:start.toISOString()},end:{dateTime:end.toISOString()},colorId:i.googleOriginalColorId||cat.googleColorId||closestGoogle(cat.color)};
}
function googleColorOf(e,calendarId){
 const calendar=googleCalendars.find(c=>c.id===calendarId);
 const explicit=e.colorId ? (googleColors?.event?.[String(e.colorId)]?.background || googlePalette.find(p=>p[0]===String(e.colorId))?.[1]) : null;
 return explicit || calendar?.backgroundColor || '#7986cb';
}
function localFromGoogle(e,calendarId){
 if(e.status==='cancelled')return null;
 const allDay=Boolean(e.start?.date);
 const rawStart=allDay?e.start.date:e.start?.dateTime;
 if(!rawStart)return null;
 const d=allDay?new Date(rawStart+'T12:00:00'):new Date(rawStart);
 const end=allDay?new Date((e.end?.date||rawStart)+'T12:00:00'):new Date(e.end?.dateTime||rawStart);
 return {id:crypto.randomUUID(),title:e.summary||'Sans titre',destination:'google-personal',category:'pers',googleImported:true,googleOriginalColor:googleColorOf(e,calendarId),googleOriginalColorId:e.colorId||null,date:localDate(d),start:allDay?'00:00':String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'),duration:Math.max(5,Math.round((end-d)/60000)),allDay,endDateExclusive:allDay?(e.end?.date||rawStart):null,priority:'Normale',notes:(e.description||'').replace(/\n\n\[Tempo ID: [^\]]+\]/g,''),photo:'',reminder:0};
}

let syncBusy=false;
async function syncGoogle(){
 if(syncBusy)return;
 if(!window.tempoGoogleLoggedIn?.())return gStatus('Connecte ton compte Tempo.');
 if(!googleToken||Date.now()>googleExpires-60000){try{await refreshGoogle()}catch(e){return gStatus('Google : '+e.message)}}
 const cal=document.getElementById('googleCalendar').value;
 if(!googleToken){gStatus('Connecte Google avant de synchroniser.');return;}
 if(cal!==TEMPO_TEST_CALENDAR){gStatus('Seul l’agenda de test est autorisé.');return;}
 localStorage.setItem(G_CAL_KEY,cal);
 if(syncBusy)return;syncBusy=true;
 gStatus('Synchronisation en cours…');
 let created=0,updated=0,imported=0,conflicts=0;
 try{
  // Import a limited rolling window; do not delete local events based on missing remote results.
  const lower=new Date();lower.setMonth(lower.getMonth()-3);
  const upper=new Date();upper.setMonth(upper.getMonth()+12);
  let page='',remote=[];
  do{
   const q=new URLSearchParams({timeMin:lower.toISOString(),timeMax:upper.toISOString(),singleEvents:'true',maxResults:'250',...(page?{pageToken:page}:{})});
   const r=await gFetch('/calendars/'+encodeURIComponent(cal)+'/events?'+q);
   remote.push(...(r.items||[]));page=r.nextPageToken||'';
  }while(page&&remote.length<3000);
  const byId=new Map(remote.map(e=>[e.id,e]));
  const tracked=new Set(Object.values(googleLinks).filter(x=>x.calendarId===cal).map(x=>x.eventId));
  for(const e of remote){
   if(tracked.has(e.id)||e.status==='cancelled')continue;
   const newItem=localFromGoogle(e,cal);if(!newItem)continue;
   items.push(newItem);
   googleLinks[newItem.id]={calendarId:cal,eventId:e.id,etag:e.etag,localHash:JSON.stringify(googleEventFromItem(newItem))};
   imported++;
  }
  // Refresh Google-origin colors without replacing locally modified event details.
  for(const [localId,link] of Object.entries(googleLinks)){
   if(link.calendarId!==cal)continue;
   const local=items.find(x=>x.id===localId);
   const remoteEvent=byId.get(link.eventId);
   if(!local || !remoteEvent || remoteEvent.status==='cancelled')continue;
   if(!local.googleImported && !('googleOriginalColor' in local) && JSON.stringify(googleEventFromItem(local))===link.localHash)local.googleImported=true;
   if(!local.googleImported)continue;
   if(JSON.stringify(googleEventFromItem(local))===link.localHash){
    const fresh=localFromGoogle(remoteEvent,cal);if(!fresh)continue;Object.assign(local,{title:fresh.title,date:fresh.date,start:fresh.start,duration:fresh.duration,allDay:fresh.allDay,endDateExclusive:fresh.endDateExclusive,notes:fresh.notes});
    local.googleOriginalColor=googleColorOf(remoteEvent,cal);
    local.googleOriginalColorId=remoteEvent.colorId||null;
    // Keep original category for imported items; the Google color is rendered independently.
    link.etag=remoteEvent.etag;
    link.localHash=JSON.stringify(googleEventFromItem(local));
   }
  }
  // Publish only items explicitly targeted to Google; do not upload internal tasks.
  for(const i of []){
   const link=googleLinks[i.id];
   if(link&&link.calendarId!==cal)continue;
   const payload=googleEventFromItem(i),hash=JSON.stringify(payload);
   if(link){
    if(hash===link.localHash)continue;
    const server=byId.get(link.eventId)||await gFetch('/calendars/'+encodeURIComponent(cal)+'/events/'+encodeURIComponent(link.eventId));
    if(server.etag!==link.etag){conflicts++;continue;}
    const result=await gFetch('/calendars/'+encodeURIComponent(cal)+'/events/'+encodeURIComponent(link.eventId),{method:'PATCH',headers:{'If-Match':link.etag},body:JSON.stringify(payload)});
    googleLinks[i.id]={calendarId:cal,eventId:result.id,etag:result.etag,localHash:hash};updated++;
   }else{
    const result=await gFetch('/calendars/'+encodeURIComponent(cal)+'/events',{method:'POST',body:JSON.stringify(payload)});
    googleLinks[i.id]={calendarId:cal,eventId:result.id,etag:result.etag,localHash:hash};created++;
   }
  }
  saveGoogleLinks();persist();render();
  gStatus(`Synchronisation terminée : ${created} créé(s), ${updated} modifié(s), ${imported} importé(s), ${conflicts} conflit(s) non écrasé(s). Lecture seule — agenda Tempo-test.`);
 }catch(e){saveGoogleLinks();persist();render();gStatus('Synchronisation interrompue : '+e.message+' — Les opérations déjà effectuées peuvent avoir été enregistrées.');}finally{syncBusy=false}
}
async function disconnectGoogle(){try{await window.tempoGoogleCall({action:'disconnect'});window.tempoGoogleClear();gStatus('Autorisation Google révoquée pour ce compte Tempo.')}catch(e){gStatus(e.message)}}
document.getElementById('googleClientId').value='210183003682-n1mkgqu3i5enpt47rkpmi780o16i1162.apps.googleusercontent.com';document.getElementById('googleClientId').readOnly=true;

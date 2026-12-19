(()=>{
const K='glpi-sync-v1', clone=x=>JSON.parse(JSON.stringify(x)), uuid=()=>{let a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;let s=Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');return s.replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5')};
let state;try{state=JSON.parse(localStorage.getItem(K))}catch{}state=state||{owner:null,base:{},deleted:[]};window.glpiRestoreBlocked=()=>!!state.owner||!!session||busy;let session=null,busy=false,seq=0,waiting={},timer;
const panel=document.createElement('section');panel.style.cssText='padding:12px;margin:12px 0;border:1px solid #b8c7d8;border-radius:12px';panel.className='sync-panel';panel.innerHTML='<strong>Synchronisation Supabase — V2.3.1 TEST</strong><p id="syncStatus" role="status">🔴 Non connecté</p><input id="syncEmail" type="email" placeholder="Adresse mail" autocomplete="username"><input id="syncPassword" type="password" placeholder="Mot de passe" autocomplete="current-password"><label for="syncRemember" style="display:block;padding:8px 0"><input id="syncRemember" type="checkbox" style="appearance:auto;width:20px;height:20px;vertical-align:middle"> Rester connecté sur cet appareil</label><button id="syncLogin">Connexion</button> <button id="syncNow">Synchroniser</button> <button id="syncLogout">Déconnexion</button>'; $('home').prepend(panel);const css=document.createElement('style');css.textContent='.sync-panel input,.sync-panel button{font:inherit;padding:9px;border:1px solid #b8c7d8;border-radius:8px;margin:3px;max-width:95%;box-sizing:border-box}.sync-panel button{background:#245fbd;color:white;cursor:pointer}.sync-panel input{background:white;color:#172c52}';document.head.append(css);
const toggle=document.createElement('button');toggle.type='button';toggle.style.cssText='float:right;margin:0;padding:4px 10px';toggle.setAttribute('aria-controls','syncControls');panel.prepend(toggle);
const controls=document.createElement('div');controls.id='syncControls';let node=$('syncEmail');while(node){const next=node.nextSibling;controls.append(node);node=next}panel.append(controls);
let expanded=true, initialized=false, lastError=false;
function setExpanded(value){expanded=value;controls.hidden=!value;toggle.textContent=value?'▴':'▾';toggle.setAttribute('aria-expanded',String(value));toggle.setAttribute('aria-label',value?'Replier les paramètres Supabase':'Ouvrir les paramètres Supabase')}
setExpanded(true);toggle.onclick=()=>setExpanded(!expanded);
const msg=(s,ok=false)=>{const pending=s==='Synchronisation…'||s==='En attente de la fin de la fiche';$('syncStatus').textContent=(pending?'🟠 ':ok?'🟢 ':'🔴 ')+s;if(pending)return;if(ok){window.glpiClearNotice210?.('sync')}else if(s!=='Non connecté'){window.glpiNotify210?.('sync','Synchronisation : '+s,s)}if(ok){if(!initialized){setExpanded(false);initialized=true}lastError=false}else{if(!lastError||s==='Non connecté')setExpanded(true);lastError=true;if(s==='Non connecté')initialized=false}};
const SK='glpi-session-v202', EK='glpi-email-v202';
const remember=$('syncRemember');
function readToken(){try{return window.NativeGLPI?.readSession?NativeGLPI.readSession():localStorage.getItem(SK)||''}catch{return ''}}
function clearToken(){if(window.NativeGLPI?.writeSession)NativeGLPI.writeSession('');else localStorage.removeItem(SK)}
function persistSession(){if(!remember.checked||!session?.refresh_token)return;let value=JSON.stringify({owner:state.owner,token:session.refresh_token});if(window.NativeGLPI?.writeSession){if(NativeGLPI.writeSession(value)!=='OK')throw Error('Session non enregistrée')}else localStorage.setItem(SK,value)}
$('syncEmail').value=localStorage.getItem(EK)||'';remember.checked=!!readToken();remember.onchange=()=>{if(!remember.checked)clearToken();else if(session)try{persistSession()}catch(e){msg(e.message)}};
async function reconnect(){if(busy||session||!remember.checked)return;let raw=readToken();if(!raw)return;busy=true;try{let saved=JSON.parse(raw);if(!state.owner||saved.owner!==state.owner)throw Error('Compte différent');let s=await request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:saved.token},'');if(s.user?.id!==state.owner)throw Error('Compte différent');session=s;session.expires_at ||= Date.now()/1000+session.expires_in;persistSession();msg('Reconnecté',true)}catch(e){if(/400|401|403|Compte différent/.test(e.message)){clearToken();remember.checked=false}msg('Reconnexion : '+e.message)}finally{busy=false}if(session)sync()}
function store(){localStorage.setItem(K,JSON.stringify(state))}
function ids(){ensureV2();let seen=new Set();meta.forEach(m=>{if(!m.syncId||seen.has(m.syncId))m.syncId=uuid();seen.add(m.syncId)})}
function payload(i){let r=rows[i],x=v2[i],h=x.history||[],last=h[h.length-1]||{};return {id:meta[i].syncId,owner_id:state.owner,nom_asei:r[0],inventaire:meta[i].inventory||'',numero_serie:r[12],controles:Object.fromEntries(r.slice(1,12).map((v,j)=>[String.fromCharCode(66+j),v])),intervenant:last.tech||'',commentaire:last.comment||'',historique:h,photos:x.photos||[],deleted_at:null}}
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
function wasDeleted230(s){try{return JSON.parse(s).at(-1)===true}catch{return false}}
function normalizeSig(s){try{return JSON.stringify(canonical(JSON.parse(s)))}catch{return s}}
for(const b of Object.values(state.base))b.sig=normalizeSig(b.sig);
function signature(p){return JSON.stringify(canonical([p.nom_asei||'',p.inventaire||'',p.numero_serie||'',Array.from({length:11},(_,j)=>p.controles?.[String.fromCharCode(66+j)]||''),p.historique||[],p.photos||[],!!p.deleted_at]))}
window.glpiSyncReply=(id,status,body)=>{let f=waiting[id];if(f){delete waiting[id];f(status,body)}};
function request(path,method='GET',body=null,token=session?.access_token||''){return new Promise((resolve,reject)=>{let id=String(++seq);waiting[id]=(status,raw)=>{clearTimeout(t);if(status<200||status>=300){let detail='';try{detail=JSON.parse(raw).message||''}catch{}return reject(Error(status===0?'Réseau indisponible':`Erreur serveur ${status}`+(detail?' : '+detail:'')))}try{resolve(JSON.parse(raw))}catch{reject(Error('Réponse invalide'))}};let t=setTimeout(()=>{delete waiting[id];reject(Error('Délai dépassé'))},50000);window.GLPISync.request(path,method,token,body===null?'':JSON.stringify(body)).then(([status,raw])=>window.glpiSyncReply(id,status,raw)).catch(()=>window.glpiSyncReply(id,0,''))})}
window.glpiScheduleSettings211=()=>schedule();
function schedule(){clearTimeout(timer);if(session)timer=setTimeout(sync,1800)}
const previousSave=save;save=function(){ids();previousSave();schedule()};const previousPersist=persistV2;persistV2=function(){previousPersist();schedule()};
const del=$('delete').onclick;$('delete').onclick=()=>{ids();let id=meta[active]?.syncId;del();if(id&&!meta.some(m=>m.syncId===id)&&state.base[id]){state.deleted.push(id);store();schedule()}};
// Bulk reset and restore are local operations; never infer remote deletions.
function apply(p){let i=meta.findIndex(m=>m.syncId===p.id);if(p.deleted_at){if(i>=0){rows.splice(i,1);meta.splice(i,1);v2.splice(i,1)}return}let r=[p.nom_asei||'',...Array.from({length:11},(_,j)=>p.controles?.[String.fromCharCode(66+j)]||''),p.numero_serie||''];let m={syncId:p.id,inventory:p.inventaire||'',serial:r[12]},x={history:p.historique||[],photos:p.photos||[]};if(i<0){rows.push(r);meta.push(m);v2.push(x)}else{rows[i]=r;meta[i]=m;v2[i]=x}}
const conflictBox=document.createElement('div');panel.append(conflictBox);
function conflictName(p,r={}){return p.nom_asei||r.nom_asei||p.inventaire||r.inventaire||p.numero_serie||r.numero_serie||p.id}
function comparison(details,p,r){
 const table=document.createElement('table');table.style.cssText='width:100%;table-layout:fixed;border-collapse:collapse;font-size:13px';
 function row(values,head=false){const tr=document.createElement('tr');for(const value of values){const td=document.createElement(head?'th':'td');td.style.cssText='padding:7px;border:1px solid #b8c7d8;overflow-wrap:anywhere;white-space:pre-wrap;vertical-align:top;text-align:left';td.textContent=value;tr.append(td)}table.append(tr)}
 row(['Champ','Version locale','Version Supabase'],true);let count=0;
 function diff(label,a,b,format=v=>String(v||'—')){if(JSON.stringify(canonical(a??''))===JSON.stringify(canonical(b??'')))return;count++;row([label,format(a),format(b)])}
 for(const [label,k] of [['Nom ASEI','nom_asei'],['Inventaire','inventaire'],['Numéro de série','numero_serie'],['Intervenant','intervenant'],['Commentaire','commentaire']])diff(label,p[k]||'',r[k]||'');
 for(let j=0;j<11;j++){let k=String.fromCharCode(66+j);diff(headers[j+1],p.controles?.[k]||'',r.controles?.[k]||'')}
 diff('Historique',p.historique||[],r.historique||[],v=>v.map(h=>[h.date||h.at||'',h.tech||'',h.comment||''].filter(Boolean).join(' — ')).join('\n')||'—');
 diff('Photos',p.photos||[],r.photos||[],v=>v.length+' photo(s) — contenu différent');diff('Suppression',!!p.deleted_at,!!r.deleted_at,v=>v?'Supprimé':'Actif');
 if(!count)row(['Autres différences','Vérifier avant de choisir','Vérifier avant de choisir']);details.append(table);
 const note=document.createElement('p');note.textContent='Synchronisation automatique suspendue pendant la comparaison. Fermez-la pour reprendre ou choisissez une version.';details.append(note);
}
function showConflict(p,r){
 const box=document.createElement('section');box.style.cssText='border:1px solid #b8c7d8;border-radius:8px;padding:10px;margin-top:10px';
 const title=document.createElement('strong');title.textContent='Conflit : '+conflictName(p,r);box.append(title);
 const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Comparer les différences';details.append(summary);
 comparison(details,p,r);details.addEventListener('toggle',()=>{if(!details.open)schedule()});box.append(details);
 for(const [label,local] of [['Conserver la version locale',true],['Conserver la version Supabase',false]]){const btn=document.createElement('button');btn.textContent=label;if(local&&r.deleted_at){btn.disabled=true;btn.title='Fiche supprimée sur le serveur'}btn.onclick=async()=>{if(busy||!session)return;if(['editor','scan'].includes(currentTab))return;if(!confirm(label+' ? Les deux versions seront archivées localement.'))return;busy=true;try{let i=meta.findIndex(m=>m.syncId===p.id);if(i<0||signature(payload(i))!==signature(p))throw Error('Fiche locale modifiée : relance la synchronisation');let fresh=await request('/rest/v1/glpi_postes?id=eq.'+p.id+'&select=*');if(fresh.length!==1||fresh[0].updated_at!==r.updated_at||signature(fresh[0])!==signature(r))throw Error('Fiche serveur modifiée : relance la synchronisation');let archiveKey='glpi-conflict-archive-'+uuid();localStorage.setItem(archiveKey,JSON.stringify({date:new Date().toISOString(),local:p,serveur:r}));let result=r;if(local){if(r.deleted_at)throw Error('Restaure cette fiche depuis la corbeille, pas depuis une ancienne copie');let res=await request('/rest/v1/glpi_postes?id=eq.'+p.id+'&updated_at=eq.'+encodeURIComponent(r.updated_at),'PATCH',{...p,updated_at:new Date().toISOString()});if(res.length!==1)throw Error('Conflit renouvelé : relance la synchronisation');result=res[0]}apply(result);previousSave();previousPersist();state.base[p.id]={sig:signature(result),date:result.updated_at};store();box.remove();render();msg('Conflit résolu',true)}catch(e){msg(e.message)}finally{busy=false}sync(true)};box.append(btn)}conflictBox.append(box)
}
async function sync(manual=false){if(!session||busy)return;if(!manual&&window.glpiPauseSync231?.())return;if(!manual&&conflictBox.querySelector('details[open]'))return;if(['editor','scan'].includes(currentTab)){msg('En attente de la fin de la fiche');return}busy=true;conflictBox.replaceChildren();msg('Synchronisation…');emit230();try{if(Date.now()/1000>session.expires_at-60){session=await request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token},'');session.expires_at ||= Date.now()/1000+session.expires_in;persistSession()}await window.glpiSettingsSync211?.(request,session.user?.id||state.owner,uuid);ids();previousSave();let remote=[];for(let offset=0;;offset+=100){let page=await request('/rest/v1/glpi_postes?select=*&order=id&limit=100&offset='+offset);remote.push(...page);if(page.length<100)break}if(!session)throw Error('Déconnecté');let conflicts=0,names=[];const blocked=new Set();const map=new Map(remote.map(p=>[p.id,p]));for(let i=0;i<meta.length;i++){let p=payload(i);if(state.base[p.id]||map.has(p.id))continue;let matches=remote.filter(q=>!q.deleted_at&&signature(q)===signature(p));if(matches.length===1&&!meta.some(m=>m.syncId===matches[0].id)){meta[i].syncId=matches[0].id;state.base[matches[0].id]={sig:signature(matches[0]),date:matches[0].updated_at}}}previousSave();store();let local=meta.map((m,i)=>payload(i));for(const p of local){let r=map.get(p.id),b=state.base[p.id];if(r){let changed=signature(p)!==b?.sig,other=signature(r)!==b?.sig;if(signature(p)===signature(r)){state.base[p.id]={sig:signature(r),date:r.updated_at};continue}if(changed&&(other||r.deleted_at)){conflicts++;names.push(conflictName(p,r));showConflict(p,r);continue}if(!changed)continue;let result=await request('/rest/v1/glpi_postes?id=eq.'+p.id+'&updated_at=eq.'+encodeURIComponent(r.updated_at),'PATCH',{...p,updated_at:new Date().toISOString()});if(result.length!==1){conflicts++;names.push(conflictName(p));continue}map.set(p.id,result[0]);state.base[p.id]={sig:signature(result[0]),date:result[0].updated_at};store()}else if(!b){let duplicate=remote.some(q=>!q.deleted_at&&((p.nom_asei&&q.nom_asei===p.nom_asei)||(p.inventaire&&q.inventaire===p.inventaire)||(p.numero_serie&&q.numero_serie===p.numero_serie)));if(duplicate){remote.filter(q=>!q.deleted_at&&((p.nom_asei&&q.nom_asei===p.nom_asei)||(p.inventaire&&q.inventaire===p.inventaire)||(p.numero_serie&&q.numero_serie===p.numero_serie))).forEach(q=>blocked.add(q.id));conflicts++;names.push(conflictName(p));continue}let result=await request('/rest/v1/glpi_postes','POST',p);if(result.length!==1)throw Error('Insertion non confirmée');map.set(p.id,result[0]);state.base[p.id]={sig:signature(result[0]),date:result[0].updated_at};store()}else conflicts++}
for(let id of [...state.deleted]){let r=map.get(id),b=state.base[id];if(!r||r.deleted_at){state.deleted=state.deleted.filter(x=>x!==id);if(r)state.base[id]={sig:signature(r),date:r.updated_at};continue}if(signature(r)!==b?.sig){conflicts++;continue}let result=await request('/rest/v1/glpi_postes?id=eq.'+id+'&updated_at=eq.'+encodeURIComponent(r.updated_at),'PATCH',{deleted_at:new Date().toISOString(),updated_at:new Date().toISOString()});if(result.length!==1){conflicts++;continue}map.set(id,result[0]);state.deleted=state.deleted.filter(x=>x!==id);state.base[id]={sig:signature(result[0]),date:result[0].updated_at};store()}
if(['editor','scan'].includes(currentTab))throw Error('Termine la fiche puis relance');for(let r of map.values()){if(blocked.has(r.id))continue;let i=meta.findIndex(m=>m.syncId===r.id),b=state.base[r.id];if(state.deleted.includes(r.id))continue;if(i>=0&&signature(payload(i))!==b?.sig)continue;if(i<0&&b&&!r.deleted_at&&!wasDeleted230(b.sig))continue;apply(r);state.base[r.id]={sig:signature(r),date:r.updated_at}}previousSave();previousPersist();store();await refresh230(map,conflicts);render();msg(conflicts?`${conflicts} conflit(s) : données conservées, contrôle manuel nécessaire${names.length?" : "+names.join(", "):""}`:!ready230?readiness231:'Synchronisé à '+new Date().toLocaleTimeString('fr-FR'),!conflicts&&ready230)}catch(e){notReady231(e.message+' — données locales conservées');msg(readiness231)}finally{busy=false;emit230()}}


// V2.3.0 : nouvelles actions atomiques. Le cache ne contient que les données du compte connecté.
let remote230=new Map(), ready230=false, retention230={days:30,revision:null}, conflict230=false;
const initial231='Synchronisation complète nécessaire avant la première opération protégée.';
let readiness231=initial231;
function notReady231(reason){ready230=false;readiness231=reason}
function conflictPending231(){return conflict230||state.deleted.length>0||conflictBox.children.length>0}
function readinessReason231(){
 if(!session)return 'Connecte Supabase.';
 if(busy)return 'Synchronisation ou opération en cours…';
 if(conflictPending231())return 'Résous les conflits ou suppressions en attente, puis synchronise.';
 return ready230?'':readiness231;
}
// Aucune mutation protégée déclenchée ici : uniquement attente et synchronisation ordinaire.
async function waitIdle231(){
 const end=Date.now()+60000;
 while(busy&&Date.now()<end)await new Promise(r=>setTimeout(r,150));
 if(busy)throw Error('Synchronisation toujours en cours. Attends sa fin avant de recommencer.');
}
window.glpiPauseSync231=()=>false;
window.glpiPrepareSelection231=async(selected,action,stillRequested=()=>true)=>{
 await waitIdle231();
 if(!stillRequested())throw Error('Aperçu annulé.');
 if(!session)throw Error('Connecte Supabase.');
 if(conflictPending231())throw Error(readinessReason231());
 try{return selection230(selected,action)}catch(e){
   // Une seule actualisation, avant tout aperçu, si la sélection locale n’est plus à jour.
   if(['editor','scan'].includes(currentTab))throw Error('Termine la fiche et reviens à la liste des postes.');
   await sync(true);
   if(!stillRequested())throw Error('Aperçu annulé.');
   return selection230(selected,action);
 }
};
window.glpiResumeSync231=()=>schedule();
function emit230(){window.glpiData230?.()}
function checkReady230(){const reason=readinessReason231();if(reason)throw Error(reason)}
window.glpiState230=()=>({connected:!!session,ready:ready230,busy,reason:readinessReason231(),conflict:conflictPending231(),days:retention230.days,trash:[...remote230.values()].filter(r=>r.deleted_at&&!r.purged_at230).map(clone)});
window.glpiBackupExtra230=()=>({date:new Date().toISOString(),account:state.owner,available:ready230,trash:[...remote230.values()].filter(r=>r.deleted_at&&!r.purged_at230).map(clone)});
function selection230(selected,action){
 checkReady230();
 if(!Array.isArray(selected)||!selected.length||selected.length>500||new Set(selected).size!==selected.length)throw Error('Sélection de 1 à 500 fiches requise');
 return selected.map(id=>{
   let r=remote230.get(id),i=meta.findIndex(m=>m.syncId===id),b=state.base[id];
   if(!r||r.purged_at230)throw Error('Fiche absente ou supprimée définitivement : synchronise');
   if(['edit','trash'].includes(action)){
     if(r.deleted_at||i<0||!b||b.date!==r.updated_at||signature(payload(i))!==b.sig||signature(r)!==b.sig)throw Error('Fiche modifiée ou non synchronisée : synchronise puis recommence');
   }else if(!r.deleted_at||i>=0)throw Error('Corbeille modifiée : synchronise puis recommence');
   return clone(r);
 });
}
window.glpiSelection230=selection230;
window.glpiBatch230=async(action,preview,patch)=>{
 let sent=false;const before=selection230(preview.map(r=>r.id),action);
 if(before.some((r,i)=>r.updated_at!==preview[i].updated_at||signature(r)!==signature(preview[i])))throw Error('Une fiche a changé depuis l’aperçu. Recommence.');
 busy=true;clearTimeout(timer);emit230();
 try{
   if(!window.glpiSafety230)throw Error('Protection de sauvegarde indisponible');
   const operation=uuid();
   await window.glpiSafety230({operation,action,before});
   if(!session)throw Error('Connexion perdue');
   sent=true;const result=await request('/rest/v1/rpc/glpi_batch230','POST',{p_action:action,p_targets:before.map(r=>({id:r.id,updated_at:r.updated_at})),p_patch:patch||{},p_operation:operation});
   if(!Array.isArray(result)||result.length!==before.length||before.some(r=>!result.some(q=>q.id===r.id)))throw Error('Réponse incomplète : synchronise avant de réessayer');
   for(const r of result){apply(r);remote230.set(r.id,r);state.base[r.id]={sig:signature(r),date:r.updated_at}}
   previousSave();previousPersist();store();render();
   const label={edit:'Modification groupée',trash:'Mise en corbeille',restore:'Restauration',purge:'Suppression définitive',expire:'Suppression des fiches échues'}[action];
   window.glpiNotify210?.('operation',label+' : '+result.length+' fiche(s)',operation);
   return {count:result.length,label};
 }catch(e){if(sent)notReady231('Résultat de la dernière opération non confirmé : synchronise et vérifie le journal. '+e.message);throw e}
 finally{busy=false;emit230();schedule()}
};
window.glpiAudit230=async()=>{
 if(!session||!ready230)throw Error(readinessReason231()||initial231);
 let result=[];
 for(let offset=0;;offset+=100){
   const page=await request('/rest/v1/glpi_audit230?select=*&order=recorded_at.desc,id.desc&limit=100&offset='+offset);
   result.push(...page);if(page.length<100)break;
 }
 return result;
};
window.glpiSetRetention230=async(days)=>{
 checkReady230();
 if(![7,15,30,60,90,180,365].includes(days))throw Error('Durée invalide');
 busy=true;emit230();
 try{
   const path='/rest/v1/glpi_retention230?owner_id=eq.'+encodeURIComponent(state.owner);
   let r=retention230.revision?await request(path+'&revision=eq.'+retention230.revision,'PATCH',{days,revision:uuid()}):await request('/rest/v1/glpi_retention230','POST',{owner_id:state.owner,days,revision:uuid()});
   if(r.length!==1)throw Error('Réglage modifié ailleurs. Synchronise puis recommence.');
   retention230=r[0];return retention230.days;
 }finally{busy=false;emit230();schedule()}
};
async function refresh230(map,conflicts){
 remote230=new Map(map);conflict230=!!conflicts;
 try{
   const r=await request('/rest/v1/glpi_retention230?owner_id=eq.'+encodeURIComponent(state.owner)+'&select=*');
   if(!Array.isArray(r))throw Error('Réponse de conservation invalide');
   retention230=r[0]||{days:30,revision:null};
   ready230=[...map.values()].every(r=>Object.prototype.hasOwnProperty.call(r,'purged_at230'));
   readiness231=ready230?'':'Colonnes de corbeille non reçues : vérifie le projet Supabase et son schéma, sans relancer le script SQL à l’aveugle.';
 }catch(e){notReady231('Contrôle de la corbeille impossible : '+e.message)}
 emit230();
}

window.glpiRestoreMerge=async(d,safety)=>{if(!session||busy)throw Error('Connecte Supabase et attends la fin de la synchronisation');if(state.deleted.length||conflictBox.children.length)throw Error('Résous les conflits et suppressions en attente');busy=true;try{
 const localBefore=JSON.stringify([rows,meta,v2]);let remote=[];for(let offset=0;;offset+=100){let page=await request('/rest/v1/glpi_postes?select=*&order=id&limit=100&offset='+offset);remote.push(...page);if(page.length<100)break}
 const norm=x=>String(x||'').trim().toUpperCase();const keys=(r,m)=>[norm(r[0]),norm(m.inventory),norm(r[12])];const occupied=meta.map((m,i)=>({id:m.syncId,k:keys(rows[i],m)}));for(const q of remote)occupied.push({id:q.id,k:[norm(q.nom_asei),norm(q.inventaire),norm(q.numero_serie)]});let additions=[],skipped=0;
 for(let i=0;i<d.rows.length;i++){let m=d.meta[i],k=keys(d.rows[i],m);if(!k.some(Boolean))throw Error('Fiche sans identifiant');if(occupied.some(o=>(m.syncId&&o.id===m.syncId)||k.some((v,j)=>v&&v===o.k[j]))){skipped++;continue}let id=uuid();occupied.push({id,k});additions.push({r:d.rows[i],m:{...m,syncId:id},v:d.v2[i]})}
 if(!confirm('Fusion prudente : '+additions.length+' fiches absentes à ajouter, '+skipped+' fiches existantes ou doublons ignorés. Aucun remplacement ni suppression. Continuer ?')||!confirm('Confirmer la fusion ?'))return 'Annulé';if(!additions.length)return 'Aucune fiche absente à restaurer';await safety();if(localBefore!==JSON.stringify([rows,meta,v2]))throw Error('Données locales modifiées : recommence');
 for(const x of additions){rows.push(x.r);meta.push(x.m);v2.push(x.v)}previousSave();previousPersist();render();return additions.length+' fiches ajoutées localement. Lance Synchroniser pour contrôle des doublons serveur.';
 }finally{busy=false}};
$('syncLogin').onclick=async()=>{if(busy)return;busy=true;try{let email=$('syncEmail').value.trim(),password=$('syncPassword').value;$('syncPassword').value='';let s=await request('/auth/v1/token?grant_type=password','POST',{email,password},'');if(state.owner&&state.owner!==s.user.id)throw Error('Cet appareil est associé à un autre compte');if(!state.owner&&!confirm('Autoriser la synchronisation des fiches locales avec ce compte Supabase ?'))return;state.owner=s.user.id;store();session=s;session.expires_at ||= Date.now()/1000+session.expires_in;localStorage.setItem(EK,email);if(remember.checked)persistSession();else clearToken();msg('Connecté',true)}catch(e){msg(e.message)}finally{busy=false}if(session)sync()};$('syncNow').onclick=()=>sync(true);$('syncLogout').onclick=()=>{if(busy)return;session=null;remote230.clear();notReady231(initial231);conflict230=false;emit230();clearToken();remember.checked=false;msg('Non connecté')};window.addEventListener('online',()=>{if(session)schedule();else reconnect()});setInterval(()=>{if(session)sync()},30000);ids();previousSave();reconnect();
})();

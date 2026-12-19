(()=>{
'use strict';
const selected=new Set(),trashSelected=new Set();
let audit=[],auditLoading=false,auditLoaded=false,batchRunning=false,opening231=false,nav231=0,preview=null;
const el=(tag,txt,cls)=>{let e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e};
const btn=(txt,fn,cls='btn secondary small')=>{let b=el('button',txt,cls);b.type='button';b.onclick=fn;return b};
const fmt=v=>v===null||v===undefined||v===''?'—':typeof v==='object'?JSON.stringify(v):String(v);
const when=v=>{const d=new Date(v);return Number.isFinite(+d)?d.toLocaleString('fr-FR'):'—'};
const name=r=>r.nom_asei||r.inventaire||r.numero_serie||r.id;
const labels={nom_asei:'Nom ASEI',inventaire:'Inventaire',numero_serie:'Numéro de série',intervenant:'Intervenant',commentaire:'Commentaire',intervention:'Dernière intervention',nombre_interventions:'Nombre d’interventions',photos:'Photos',deleted_at:'Date de suppression',deleted_by230:'Auteur de la suppression',purged_at230:'Suppression définitive'};
for(let j=1;j<=11;j++)labels[String.fromCharCode(65+j)]=headers[j];
const actions={creation:'Création',modification:'Modification',groupe:'Modification groupée',corbeille:'Mise en corbeille',restauration:'Restauration',purge:'Suppression définitive'};
const css=el('style');css.textContent=`
.g230bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.g230row{display:flex;gap:10px;align-items:center;padding:5px 0}
.g230row>.item{flex:1;min-width:0;width:auto;margin:0}
.g230row input[type=checkbox],.g230field input[type=checkbox]{appearance:auto;width:23px;height:23px;flex-shrink:0;accent-color:#245fbd;margin:5px}
.g230panel{margin:12px 0;padding:13px;border:1px solid #cad6e5;border-radius:12px;background:#fff;color:#172c52}
.g230panel summary{cursor:pointer;padding:7px;line-height:1.4}
.g230tablewrap{overflow:auto;max-height:45vh}
.g230table{width:100%;border-collapse:collapse;font-size:13px;text-align:left;overflow-wrap:anywhere}
.g230table td,.g230table th{padding:9px;border-bottom:1px solid #dce4ef;vertical-align:top}
.g230table th{background:#edf3fa;position:sticky;top:0;white-space:nowrap;overflow-wrap:normal}
.g230dialog .g230table{min-width:420px}
.g230field{display:grid;grid-template-columns:24px minmax(100px,1fr) minmax(110px,1fr);align-items:center;gap:8px;margin:6px 0}
.g230field input:not([type=checkbox]),.g230field select{min-width:0;width:100%;box-sizing:border-box;font:inherit}
.g230dialog{box-sizing:border-box;width:min(760px,94vw);max-height:90vh;overflow:auto;border:1px solid #cad6e5;border-radius:15px;padding:18px;background:white;color:#172c52}
.g230dialog::backdrop{background:#172c5280}
.g230notice{font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;color:#385474}
.g230trashitem{padding:10px 4px;border-bottom:1px solid #dce4ef;display:flex;align-items:flex-start;gap:10px}
.g230trashitem>div{flex:1;min-width:0;overflow-wrap:anywhere}
.g230trashitem p{margin:4px 0}
.g230trashitem input{appearance:auto;width:22px;height:22px;flex-shrink:0}
@media(max-width:480px){.g230field{grid-template-columns:24px 1fr}.g230field input:not([type=checkbox]),.g230field select{grid-column:2}.g230table th,.g230table td{padding:6px}}
`;document.head.append(css);
const list=$('postItems'),toolbar=el('div',undefined,'g230bar');
const selectAll=btn('Tout sélectionner (filtre)',()=>{for(const id of visibleIds())selected.add(id);decorate()});
const clear=btn('Tout désélectionner',()=>{selected.clear();decorate()});
const selectedCount=el('strong','0 sélectionné');
const mod=btn('Modifier la sélection',()=>openAction('edit',[...selected]),'btn small');
const remove=btn('Mettre en corbeille',()=>openAction('trash',[...selected]),'btn danger small');
toolbar.append(selectAll,clear,selectedCount,mod,remove);
const info=el('p',undefined,'g230notice');list.before(toolbar,info);
function visibleIds(){return [...list.querySelectorAll('.item[data-index]')].map(b=>meta[Number(b.dataset.index)]?.syncId).filter(Boolean)}
function decorate(){
 const valid=new Set(visibleIds());
 // Une sélection ne reste jamais cachée par un changement de recherche ou de statut.
 for(const id of selected)if(!valid.has(id))selected.delete(id);
 for(const b of list.querySelectorAll('.item[data-index]')){
   const i=Number(b.dataset.index),id=meta[i]?.syncId;if(!id)continue;
   let wrapper=b.parentElement,check;
   if(!wrapper.classList.contains('g230row')){
     wrapper=el('div',undefined,'g230row');b.before(wrapper);check=el('input');check.type='checkbox';check.dataset.glpiSelect=id;check.setAttribute('aria-label','Sélectionner '+(rows[i][0]||meta[i].inventory||'la fiche'));
     check.onchange=()=>{if(check.checked)selected.add(id);else selected.delete(id);selectionState()};wrapper.append(check,b);
   }else check=wrapper.querySelector('input');
   check.checked=selected.has(id);check.disabled=batchRunning||opening231;
 }
 selectionState();
}
function selectionState(){
 const n=selected.size;selectedCount.textContent=n+' sélectionné(s)';
 mod.disabled=remove.disabled=!n||batchRunning||opening231;clear.disabled=!n||batchRunning||opening231;selectAll.disabled=!visibleIds().length||batchRunning||opening231;
 const s=window.glpiState230();
 info.textContent=opening231?'Vérification de la sélection et de la synchronisation…':s.reason||'Sélection limitée aux fiches affichées. Sauvegarde chiffrée obligatoire avant validation.';
}
const trash=el('details',undefined,'g230panel');trash.id='trash230';
const trashTitle=el('summary','Corbeille (0)');const trashText=el('p',undefined,'g230notice');
const keepLabel=el('label','Conserver au moins : '),keep=el('select');keep.id='retention230';
for(const n of [7,15,30,60,90,180,365]){const o=el('option',n+' jours');o.value=n;keep.append(o)}
keepLabel.append(keep);
const keepSave=btn('Enregistrer',async()=>{try{await window.glpiSetRetention230(Number(keep.value));trashText.textContent='Durée enregistrée et synchronisée.'}catch(e){trashText.textContent=e.message}});
const keepRow=el('div',undefined,'g230bar');keepRow.append(keepLabel,keepSave);
const trashBar=el('div',undefined,'g230bar'),trashCount=el('strong');
const allTrash=btn('Tout sélectionner',()=>{trashSelected.clear();for(const r of window.glpiState230().trash)trashSelected.add(r.id);drawTrash()});
const noTrash=btn('Tout désélectionner',()=>{trashSelected.clear();drawTrash()});
const restoreTrash=btn('Restaurer la sélection',()=>openAction('restore',[...trashSelected]),'btn small');
const purgeTrash=btn('Supprimer définitivement',()=>openAction('purge',[...trashSelected]),'btn danger small');
const emptyTrash=btn('Vider la corbeille',()=>openAction('purge',window.glpiState230().trash.map(r=>r.id)),'btn danger small');
const expireTrash=btn('Supprimer les fiches échues',()=>openAction('expire',expired().map(r=>r.id)),'btn danger small');
trashBar.append(allTrash,noTrash,trashCount,restoreTrash,purgeTrash,emptyTrash,expireTrash);
const trashList=el('div');
trash.append(trashTitle,keepRow,el('p','Les fiches échues restent récupérables jusqu’à une suppression définitive confirmée. L’historique et les sauvegardes restent conservés.','g230notice'),trashText,trashBar,trashList);
list.before(trash);
function expired(){const st=window.glpiState230();return st.trash.filter(r=>Date.now()-new Date(r.deleted_at).getTime()>=st.days*86400000)}
function drawTrash(){
 const s=window.glpiState230(),items=s.trash.sort((a,b)=>String(b.deleted_at).localeCompare(String(a.deleted_at)));
 trashTitle.textContent='Corbeille ('+items.length+')';if(document.activeElement!==keep)keep.value=String(s.days);
 keep.disabled=keepSave.disabled=!s.ready||s.busy||batchRunning||opening231||s.conflict;
 const valid=new Set(items.map(r=>r.id));for(const id of trashSelected)if(!valid.has(id))trashSelected.delete(id);
 trashCount.textContent=trashSelected.size+' sélectionné(s)';
 const disabled=!s.connected||batchRunning||opening231||s.conflict;
 for(const b of [restoreTrash,purgeTrash])b.disabled=disabled||!trashSelected.size;
 emptyTrash.disabled=allTrash.disabled=disabled||!items.length;noTrash.disabled=!trashSelected.size||batchRunning||opening231;expireTrash.disabled=disabled||!expired().length;
 trashText.textContent=opening231?'Vérification de la sélection et de la synchronisation…':s.reason||expired().length+' fiche(s) arrivées à échéance.';
 trashList.replaceChildren();
 if(!items.length){trashList.append(el('p',s.ready?'Corbeille vide.':'Aucune donnée chargée.'));return}
 for(const r of items){
   const line=el('div',undefined,'g230trashitem'),c=el('input');c.type='checkbox';c.checked=trashSelected.has(r.id);c.disabled=batchRunning||opening231;c.setAttribute('aria-label','Sélectionner '+name(r));c.onchange=()=>{if(c.checked)trashSelected.add(r.id);else trashSelected.delete(r.id);drawTrash()};
   const details=el('div'),title=el('strong',name(r));
   details.append(title,el('p','Inventaire : '+fmt(r.inventaire)+' · Série : '+fmt(r.numero_serie)),el('p','Supprimé le '+when(r.deleted_at)+' par '+(r.deleted_by230||'Auteur non enregistré (ancienne version)'),'g230notice'));
   if(Date.now()-new Date(r.deleted_at).getTime()>=s.days*86400000)details.append(el('p','Conservation arrivée à échéance','g230notice'));
   const bar=el('div',undefined,'g230bar'),one=btn('Restaurer',()=>openAction('restore',[r.id])),del=btn('Supprimer définitivement',()=>openAction('purge',[r.id]),'btn danger small');one.disabled=del.disabled=disabled;bar.append(one,del);details.append(bar);line.append(c,details);trashList.append(line);
 }
}
// Journal, avec filtres cumulatifs et export de la vue filtrée.
const hist=el('details',undefined,'g230panel');hist.id='audit230';const hTitle=el('summary','Historique détaillé');const hControls=el('div',undefined,'g230bar'),hStatus=el('p',undefined,'g230notice'),hBody=el('div',undefined,'g230tablewrap');
function input(id,type,placeholder){const n=el('input');n.id=id;n.type=type;if(placeholder)n.placeholder=placeholder;n.className='search';n.setAttribute('aria-label',placeholder||id);n.oninput=drawAudit;return n}
const from=input('auditFrom230','date'),to=input('auditTo230','date'),material=input('auditMaterial230','search','Matériel / inventaire / série / ID'),tech=input('auditTech230','search','Intervenant ou auteur');
const fromL=el('label','Du '),toL=el('label','Au ');from.setAttribute('aria-label','Date de début');to.setAttribute('aria-label','Date de fin');fromL.append(from);toL.append(to);
const refresh=btn('Actualiser',loadAudit),reset=btn('Effacer les filtres',()=>{for(const n of [from,to,material,tech])n.value='';drawAudit()}),exportAudit=btn('Exporter Excel',async()=>{try{const n=await window.glpiExportAudit230(makeXlsx(matrix()));hStatus.textContent='Export enregistré : '+n}catch(e){hStatus.textContent=e.message}});
hControls.append(fromL,toL,material,tech,refresh,reset,exportAudit);hist.append(hTitle,el('p','Le journal des changements est partagé par Supabase à partir de la V2.3.0. Les anciennes interventions restent visibles dans les fiches.','g230notice'),hControls,hStatus,hBody);trash.after(hist);
function dateLocal(v){let d=new Date(v);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function filtered(){
 const q=material.value.trim().toLocaleLowerCase(),t=tech.value.trim().toLocaleLowerCase();
 return audit.filter(r=>{const d=dateLocal(r.recorded_at);
 const identifiers=[r.materiel,r.inventaire,r.numero_serie,r.poste_id,...['nom_asei','inventaire','numero_serie'].flatMap(k=>[r.changes?.[k]?.avant,r.changes?.[k]?.apres])].join(' ').toLocaleLowerCase();
 return (!from.value||d>=from.value)&&(!to.value||d<=to.value)&&(!q||identifiers.includes(q))&&(!t||[r.intervenant,r.actor].join(' ').toLocaleLowerCase().includes(t))});
}
function changeEntries(r){return Object.entries(r.changes||{}).map(([k,v])=>[labels[k]||k,fmt(v.avant),fmt(v.apres)])}
function matrix(){return [['Date et heure','Matériel','ID fiche','Intervenant','Auteur','Action','ID opération','Champ','Ancienne valeur','Nouvelle valeur'],...filtered().flatMap(r=>changeEntries(r).map(x=>[when(r.recorded_at),r.materiel,r.poste_id,r.intervenant,r.actor,actions[r.action]||r.action,r.operation_id||'',...x]))]}
function table(headers,data){const t=el('table',undefined,'g230table'),thead=el('thead'),hr=el('tr');headers.forEach(v=>hr.append(el('th',v)));thead.append(hr);t.append(thead);const body=el('tbody');for(const r of data){const tr=el('tr');for(const v of r)tr.append(el('td',v));body.append(tr)}t.append(body);return t}
function drawAudit(){
 const r=filtered();hBody.replaceChildren();exportAudit.disabled=!auditLoaded||!r.length||auditLoading;
 if(auditLoading){hStatus.textContent='Chargement du journal…';return}
 if(!auditLoaded){hStatus.textContent='Actualise pour charger les données du serveur.';return}
 hStatus.textContent=r.length+' événement(s) — '+changeEntriesCount(r)+' changement(s)'+(r.length>200?' · 200 premiers affichés ; export complet.':'');
 hBody.append(table(['Date / matériel','Intervenant / auteur','Action','Avant → après'],r.slice(0,200).map(x=>[when(x.recorded_at)+'\n'+x.materiel,x.intervenant+'\n'+x.actor,(actions[x.action]||x.action)+(x.operation_id?' · lot '+x.operation_id.slice(0,8):''),changeEntries(x).map(([k,a,b])=>k+' : '+a+' → '+b).join('\n')])));
 hBody.querySelector('table').style.whiteSpace='pre-wrap';
}
function changeEntriesCount(r){return r.reduce((n,x)=>n+Object.keys(x.changes||{}).length,0)}
async function loadAudit(){
 if(auditLoading)return;auditLoading=true;drawAudit();
 try{audit=await window.glpiAudit230();auditLoaded=true;auditLoading=false;drawAudit()}
 catch(e){auditLoading=false;auditLoaded=false;audit=[];drawAudit();hStatus.textContent=e.message}
}
hist.ontoggle=()=>{if(hist.open)loadAudit()};
function makeXlsx(data){
 const clean=v=>xmlEscape(String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').slice(0,32767));
 const sheet='<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+data.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+clean(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
 return zipStore([
 ['[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
 ['_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ['xl/workbook.xml','<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Historique" sheetId="1" r:id="rId1"/></sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
 ['xl/worksheets/sheet1.xml',sheet]]);
}
// Aperçu modal, champs indépendants, choix de vider explicitement et confirmation du risque.
const dialog=el('dialog',undefined,'g230dialog');dialog.id='action230';document.body.append(dialog);
const titles={edit:'Modification groupée',trash:'Mettre en corbeille',restore:'Restaurer',purge:'Suppression définitive',expire:'Supprimer les fiches échues'};
window.glpiPauseSync231=()=>opening231||dialog.open;
dialog.addEventListener('cancel',e=>{if(batchRunning)e.preventDefault()});
dialog.addEventListener('close',()=>window.glpiResumeSync231?.());
async function openAction(action,ids){
 if(batchRunning||opening231||dialog.open||!ids.length)return;
 const nav=nav231,search=$('search').value,filter=$('filterStatus').value;
 const stillRequested=()=>nav===nav231&&currentTab==='posts'&&$('search').value===search&&$('filterStatus').value===filter;
 let before;
 opening231=true;decorate();drawTrash();
 try{before=await window.glpiPrepareSelection231(ids,action,stillRequested)}
 catch(e){if(stillRequested())alert(e.message);return}
 finally{opening231=false;decorate();drawTrash();window.glpiResumeSync231?.()}
 if(!stillRequested())return;
 const title=el('h2',titles[action]+' — '+before.length+' fiche(s)');dialog.replaceChildren(title);
 const fields=el('div'),previewBtn=btn('Afficher l’aperçu',showPreview,'btn small'),cancel=btn('Annuler',()=>dialog.close()),validate=btn('Confirmer et enregistrer',perform,action==='purge'||action==='expire'?'btn danger':'btn');validate.disabled=true;
 const previewBody=el('div',undefined,'g230tablewrap'),message=el('p',undefined,'g230notice'),chosen=[];
 const safetyBtn=btn('Ouvrir les sauvegardes',()=>{dialog.close();tab('tools');$('gPass')?.scrollIntoView?.({block:'center'});$('gPass')?.focus?.()});
 safetyBtn.hidden=true;
 function safetyReady(){
   const status=window.glpiSafetyStatus231?.();
   safetyBtn.hidden=!!status?.unlocked;
   if(!status?.unlocked){message.textContent='Sauvegarde verrouillée : dans Outils, active le mot de passe de sauvegarde (12 caractères minimum) pour cette session. Puis reviens à la sélection. Aucune opération envoyée.';return false}
   if(status.busy){message.textContent='Une sauvegarde est déjà en cours. Attends sa fin puis affiche à nouveau l’aperçu.';return false}
   return true;
 }
 preview=null;
 function addField(key,label,values){
   const row=el('div',undefined,'g230field'),check=el('input');check.type='checkbox';check.setAttribute('aria-label','Modifier '+label);
   let val=values?el('select'):el('input');
   if(values){for(const v of [...new Set(['',...values])]){const o=el('option',v||'— Vider le champ —');o.value=v;val.append(o)}}
   else{val.type='text';val.placeholder='Valeur (vide = effacer)'}
   val.setAttribute('aria-label',label);val.disabled=true;
   check.onchange=()=>{val.disabled=!check.checked;invalidate()};val.oninput=invalidate;val.onchange=invalidate;
   row.append(check,el('label',label),val);fields.append(row);chosen.push({key,check,val});
 }
 function invalidate(){preview=null;validate.disabled=true;previewBody.replaceChildren();message.textContent='Actualise l’aperçu après chaque changement.'}
 function readPatch(){const p={};for(const x of chosen.filter(x=>x.check.checked)){if(x.key==='tech'||x.key==='comment')p[x.key]=x.val.value;else(p.controles??={})[x.key]=x.val.value}return p}
 if(action==='edit'){
   dialog.append(el('p','Coche uniquement les champs à modifier. Les autres valeurs restent inchangées.'));
   const techs=[...$('tech').options].map(o=>o.value).concat(before.map(r=>r.intervenant||''));
   addField('tech','Intervenant',techs);addField('comment','Commentaire');
   for(let j=1;j<=11;j++)addField(String.fromCharCode(65+j),headers[j],lists[j]);
   dialog.append(fields);
 }else dialog.append(el('p',action==='trash'?'Les fiches quittent les compteurs actifs et restent récupérables.':action==='restore'?'Les fiches reviennent dans la liste active, sauf doublon. Le lot entier est alors refusé.':'Les fiches seront irrécupérables depuis la corbeille. Une sauvegarde chiffrée et le journal seront conservés.'));
 function showPreview(){
   let patch=action==='edit'?readPatch():{};
   if(action==='edit'&&!Object.keys(patch).length){message.textContent='Coche au moins un champ.';return}
   const changes=before.flatMap(r=>{
     if(action!=='edit')return [[name(r),titles[action],r.deleted_at?when(r.deleted_at):'Active','']];
     const result=[];for(const k of ['tech','comment'])if(Object.hasOwn(patch,k))result.push([name(r),labels[k==='tech'?'intervenant':'commentaire'],fmt(r[k==='tech'?'intervenant':'commentaire']),fmt(patch[k])]);
     for(const [k,v] of Object.entries(patch.controles||{}))result.push([name(r),labels[k],fmt(r.controles?.[k]),fmt(v)]);
     return result;
   });
   previewBody.replaceChildren(table(['Matériel','Action / champ','Avant','Après'],changes));preview={patch,before};validate.disabled=!safetyReady();if(!validate.disabled)message.textContent='Aperçu prêt. Vérifie les données puis confirme. Synchronisation automatique suspendue pendant cet aperçu.';
 }
 async function perform(){
   if(!preview||batchRunning||validate.disabled)return;
   if(!safetyReady()){validate.disabled=true;return}
   if(!confirm(titles[action]+' : confirmer '+before.length+' fiche(s) ?'))return;
   if(['purge','expire'].includes(action)&&!confirm('DERNIÈRE CONFIRMATION : supprimer définitivement ces '+before.length+' fiches ?'))return;
   batchRunning=true;validate.disabled=cancel.disabled=previewBtn.disabled=true;message.textContent='Sauvegarde chiffrée et opération atomique en cours…';fields.querySelectorAll('input,select').forEach(n=>n.disabled=true);
   try{const r=await window.glpiBatch230(action,preview.before,preview.patch);selected.clear();trashSelected.clear();dialog.close();alert(r.label+' : '+r.count+' fiche(s).');if(hist.open)loadAudit()}
   catch(e){safetyBtn.hidden=!!window.glpiSafetyStatus231?.().unlocked;message.textContent='Opération non confirmée : '+e.message+'\nFerme cet aperçu, synchronise et vérifie l’état avant tout nouvel essai. Aucun nouvel essai automatique.'}
   finally{batchRunning=false;cancel.disabled=false;decorate();drawTrash()}
 }
 const bar=el('div',undefined,'g230bar');bar.append(previewBtn,cancel,safetyBtn,validate);dialog.append(previewBody,message,bar);dialog.showModal();
 if(action!=='edit')showPreview();else safetyReady();
}
// Suppression individuelle : jamais de suppression locale directe dans une base liée.
$('delete').textContent='Mettre en corbeille';
$('delete').onclick=()=>{const id=meta[active]?.syncId;if(!id)return;tab('posts');openAction('trash',[id])};
$('resetBtn').textContent='Ouvrir la sélection des fiches';
$('resetBtn').onclick=()=>{tab('posts');$('search').value='';$('filterStatus').value='all';render();selectAll.click();info.textContent='Vérifie la sélection puis clique sur « Mettre en corbeille ». Aucune suppression directe.'};
const priorRender=render;render=function(){priorRender();decorate();drawTrash()};
$('search').oninput=render;$('filterStatus').onchange=render;
const oldTab=tab;tab=function(t){const old=currentTab;if(t!==old)nav231++;if(t!=='posts')selected.clear();oldTab(t);if(['editor','scan'].includes(old)&&!['editor','scan'].includes(t))window.glpiResumeSync231?.()};
window.glpiData230=()=>{decorate();drawTrash();if(!window.glpiState230().connected){audit=[];auditLoaded=false;drawAudit()}else if(hist.open&&!window.glpiState230().busy&&!batchRunning)loadAudit()};
render();
})();

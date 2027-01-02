'use strict';
const $=id=>document.getElementById(id),nf=n=>Number(n).toLocaleString('nl-NL'),date=s=>s?s.split('-').reverse().join('-'):'–';
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
const svg=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
const worker=new Worker('worker.js?v=6.4');let info,selection,resultId=0,detailId=0,detailRows=[],page=0,world=[],pendingFile=null,loading=false,galleryKey='',mapA,mapB;
const selectedCountries=new Set(),draftCountries=new Set(),expandedRegions=new Set();let countryGroups=[],draftChecks=[];let timer,loadOrigin='stored',needsMigration=false,regionsMap=[],lastFitKey='';
function status(msg='',error=false){$('status').textContent=msg;$('status').classList.toggle('error',error);}
// Save plain bytes and the filename, not a browser File object. Safari may
// restore a File as a nameless Blob, or remove website storage altogether.
function isBuffer(value){return Object.prototype.toString.call(value)==='[object ArrayBuffer]'&&value.byteLength>0;}
async function normalizeExport(value){
 if(!value)throw Error('Geen opgeslagen export.');
 const bytes=isBuffer(value.bytes)?value.bytes:typeof value.arrayBuffer==='function'?await value.arrayBuffer():null;
 if(!isBuffer(bytes))throw Error('De opgeslagen export is onleesbaar.');
 const sig=new Uint8Array(bytes,0,Math.min(4,bytes.byteLength));
 const zip=sig.length>=4&&sig[0]===80&&sig[1]===75;
 const name=typeof value.name==='string'&&/\.(zip|csv)$/i.test(value.name)?value.name:zip?'eBird-export.zip':'eBird-export.csv';
 return {format:2,name,bytes,savedAt:value.savedAt||Date.now()};
}
function setBusy(value){loading=value;for(const id of ['upload','clearData'])$(id).disabled=value;}
function finishLoad(){pendingFile=null;setBusy(false);}
function showNoExport(msg,error=false){$('fileState').textContent='Geen actief bestand';$('source').textContent='Kies je meest recente eBird ZIP- of CSV-export.';$('fileMeta').hidden=true;$('filters').hidden=true;$('dashboard').hidden=true;status(msg,error);}
async function load(file,origin='upload'){
 if(loading)return;setBusy(true);loadOrigin=origin;needsMigration=origin==='stored'&&(file.format!==2||!isBuffer(file.bytes));pendingFile=null;
 status(origin==='stored'?'Lokaal opgeslagen export herstellen…':'Nieuwe export verwerken…');
 try{
  pendingFile=await normalizeExport(file);
  // Transfer a copy; the original buffer remains available for local storage.
  const buffer=pendingFile.bytes.slice(0);
  worker.postMessage({type:'load',name:pendingFile.name,buffer},[buffer]);
 }catch(e){finishLoad();if(!info)showNoExport('Export kon niet worden geopend. Kies je meest recente export. '+e.message,true);else status('Nieuw bestand niet geladen; vorige export blijft actief. '+e.message,true);}
}
function db(){return new Promise((resolve,reject)=>{
 const request=indexedDB.open('my-birding-life',1);let settled=false;
 const fail=msg=>{if(settled)return;settled=true;clearTimeout(timer);reject(Error(msg));};
 const timer=setTimeout(()=>fail('Lokale opslag reageert niet.'),8000);
 request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('exports'))request.result.createObjectStore('exports');};
 request.onsuccess=()=>{if(settled){request.result.close();return;}settled=true;clearTimeout(timer);resolve(request.result);};
 request.onerror=()=>fail(request.error?.message||'Lokale opslag niet beschikbaar.');
 request.onblocked=()=>fail('Lokale opslag is geblokkeerd.');
 });}
async function storage(method,value){
 const d=await db();return new Promise((resolve,reject)=>{
  try{
   const tr=d.transaction('exports',method==='get'?'readonly':'readwrite'),s=tr.objectStore('exports');
   const req=method==='get'?s.get('latest'):method==='put'?s.put(value,'latest'):s.delete('latest');
   tr.oncomplete=()=>{d.close();resolve(req.result);};
   tr.onerror=tr.onabort=()=>{d.close();reject(tr.error||Error('Lokale opslag mislukt.'));};
  }catch(e){d.close();reject(e);}
 });
}
async function saveExport(record){
 await storage('put',record);
 const verified=await storage('get');
 if(!verified||verified.format!==2||verified.name!==record.name||!isBuffer(verified.bytes)||verified.bytes.byteLength!==record.bytes.byteLength||verified.savedAt!==record.savedAt)throw Error('Lokale opslag kon niet worden bevestigd.');
}
async function boot(){
 if(loading)return;setBusy(true);
 try{
  const file=await storage('get');setBusy(false);
  if(file){load(file,'stored');return;}
  showNoExport('Geen lokaal opgeslagen export gevonden. Kies eenmalig je meest recente eBird-export.');
 }catch(e){setBusy(false);showNoExport('Lokale opslag kon niet worden geopend. Kies je export opnieuw. Er wordt geen oud standaardbestand geladen.',true);}
}
$('upload').onchange=e=>{
 const f=e.target.files[0];if(f){
  // Best effort: browser may decline persistent storage (notably on iOS).
  try{if(typeof navigator!=='undefined'&&navigator.storage?.persist)navigator.storage.persist().catch(()=>{});}catch(_){}
  load(f);
 }e.target.value='';
};
$('clearData').onclick=async()=>{if(loading)return;if(!confirm('De lokaal opgeslagen export wissen? Het actieve dashboard blijft zichtbaar totdat je de pagina herlaadt.'))return;setBusy(true);try{await storage('delete');if(info)$('saveState').textContent='Niet lokaal bewaard';status('Lokale reserve gewist. De actieve export blijft zichtbaar tot herladen. Kies bij een volgende start je export opnieuw.');}catch(e){status('Lokale reserve kon niet worden gewist.',true);}finally{setBusy(false);}};
worker.onmessage=async({data:m})=>{
 if(m.type==='progress'){status(m.message);return;}
 if(m.type==='error'){if(m.operation==='load'){finishLoad();if(!info){showNoExport('De export kon niet worden verwerkt. Kies je meest recente bestand. '+m.message,true);}else status('Nieuw bestand niet geladen; vorige export blijft actief. '+m.message,true);}else status(m.message,true);return;}
 if(m.type==='ready'){resultId++;detailId++;info=m.info;const record=pendingFile,origin=loadOrigin;
  $('fileState').textContent='✓ Eigen eBird-export actief';
  $('source').textContent=info.source;$('fileMeta').hidden=false;$('rawCount').textContent=nf(info.raw);$('latestDate').textContent=date(info.latest);
  $('saveState').textContent='Opslag controleren…';status('');initialize();
  try{if(origin!=='stored'||needsMigration)await saveExport(record);$('saveState').textContent='Lokaal bewaard';if(origin==='stored')status('');}
  catch(e){$('saveState').textContent='Opslag niet bevestigd';status('Export geladen, maar lokaal bewaren is niet bevestigd. Houd je originele bestand bij de hand; bij herstart kan opnieuw kiezen nodig zijn.',true);}
  finishLoad();return;}
 if(m.type==='selection'&&m.id===resultId){selection=m.result;renderSelection();}
 if(m.type==='detail'&&m.id===detailId){detailRows=m.rows;page=0;renderDetail();}
};
worker.onerror=e=>{finishLoad();status('De verwerking is onverwacht gestopt. Vernieuw de pagina en probeer opnieuw.',true);};
function options(node,values){node.replaceChildren(...values.map(([v,label])=>{const o=el('option','',label);o.value=v;return o;}));}
function initialize(){
 $('dashboard').hidden=false;$('filters').hidden=false;selectedCountries.clear();draftCountries.clear();expandedRegions.clear();countryGroups=groupCountries(info.countryList);galleryKey='';lastFitKey='';

 const yr=[];for(let y=info.min;y<=info.max;y++)yr.push([y,y]);options($('from'),yr);options($('to'),yr);$('from').value=info.min;$('to').value=info.max;$('countrySearch').value='';renderCountries();
 options($('countryDetail'),info.countryList);
 $('audit').replaceChildren(el('p','',nf(info.raw)+' geldige invoerregels; '+nf(info.count)+' regels op soortniveau; '+nf(info.species)+' soorten.'),el('p','',nf(info.unknown.length)+' soorten buiten de referentietaxonomie (voorlopig meegeteld).'),table(['Engelse naam','Wetenschappelijke naam'],info.unknown.map(r=>[r.c,r.s])),el('p','fine','De oude Life List is bewaard maar wordt niet gebruikt voor de berekeningen. Hybriden, onzekere combinaties en niet-telbare taxa zijn uitgesloten; erkende ondersoorten worden gekoppeld.'));
 requestSelection();
}
const regionOrder=['Europa','Afrika','Azië','Noord-Amerika','Midden-Amerika & Cariben','Zuid-Amerika','Oceanië','Overig'];
function groupCountries(list){
 const groups=new Map();
 for(const [code,name,region='Overig'] of list){if(!groups.has(region))groups.set(region,[]);groups.get(region).push([code,name]);}
 return [...groups].sort(([a],[b])=>(regionOrder.indexOf(a)<0?99:regionOrder.indexOf(a))-(regionOrder.indexOf(b)<0?99:regionOrder.indexOf(b)));
}
function geographicSummary(choice,compact=false){
 if(!choice.size||choice.size===info.countryList.length)return 'Alle landen';
 const parts=[];
 for(const [region,members] of countryGroups){
  const checked=members.filter(([code])=>choice.has(code));
  if(!checked.length)continue;
  if(checked.length===members.length&&members.length>1)parts.push(region);
  else if(checked.length<=2)parts.push(...checked.map(([,name])=>name));
  else parts.push(region+' ('+checked.length+'/'+members.length+')');
 }
 if(compact&&parts.length>2)return choice.size+' landen · '+countryGroups.filter(([,countries])=>countries.some(([code])=>choice.has(code))).length+' regio’s';
 return parts.join(', ');
}
function updateCountrySummary(){$('countrySummary').textContent=geographicSummary(selectedCountries,true);}
function syncDraft(){
 for(const {input,members} of draftChecks){const n=members.filter(code=>draftCountries.has(code)).length;input.checked=n===members.length;input.indeterminate=n>0&&n<members.length;}
 $('draftCount').textContent=draftCountries.size===0?'Geen specifieke keuze · alle landen':draftCountries.size===info.countryList.length?'Alle landen geselecteerd':nf(draftCountries.size)+' van '+nf(info.countryList.length)+' landen geselecteerd';
}
function renderCountries(){
 if(!info)return;
 const q=$('countrySearch').value.trim().toLocaleLowerCase('nl'),container=$('countryChecks'),scroll=container.scrollTop;
 draftChecks=[];const groups=[];
 for(const [region,members] of countryGroups){
  const regionMatches=region.toLocaleLowerCase('nl').includes(q),visible=regionMatches?members:members.filter(([code,name])=>[code,name].some(v=>v.toLocaleLowerCase('nl').includes(q)));
  if(!visible.length)continue;
  const section=el('div','geo-group'),head=el('div','geo-group-head'),label=el('label','geo-group-label'),input=el('input');input.type='checkbox';input.dataset.region=region;input.setAttribute('aria-label',region);const codes=members.map(([code])=>code);
  draftChecks.push({input,members:codes});
  input.onchange=()=>{for(const code of codes)input.checked?draftCountries.add(code):draftCountries.delete(code);syncDraft();};
  const text=el('span','geo-region-name',region),count=el('small','geo-region-count',nf(members.length));label.append(input,text,count);
  const expanded=!!q||expandedRegions.has(region),toggle=el('button','geo-expand',expanded?'▾':'▸');toggle.type='button';toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-label',(expanded?'Verberg landen van ':'Toon landen van ')+region);
  toggle.disabled=!!q;toggle.onclick=()=>{expandedRegions.has(region)?expandedRegions.delete(region):expandedRegions.add(region);renderCountries();};
  head.append(label,toggle);section.append(head);
  if(expanded){
   const list=el('div','geo-children');
   for(const [code,name] of visible){const child=el('label','geo-country'),check=el('input');check.type='checkbox';check.dataset.country=code;check.setAttribute('aria-label',name);draftChecks.push({input:check,members:[code]});check.onchange=()=>{check.checked?draftCountries.add(code):draftCountries.delete(code);syncDraft();};child.append(check,el('span','',name));list.append(child);}
   section.append(list);
  }
  groups.push(section);
 }
 container.replaceChildren(...(groups.length?groups:[el('p','muted geo-empty','Geen landen of regio’s gevonden.')]));
 if(!q)container.scrollTop=scroll||0;else container.scrollTop=0;
 syncDraft();updateCountrySummary();
}
$('countryDetails').ontoggle=()=>{if($('countryDetails').open){
 draftCountries.clear();selectedCountries.forEach(c=>draftCountries.add(c));expandedRegions.clear();
 for(const [region,members] of countryGroups){const n=members.filter(([code])=>draftCountries.has(code)).length;if(n>0&&n<members.length)expandedRegions.add(region);}
 $('countrySearch').value='';$('countryChecks').scrollTop=0;renderCountries();
 const pop=$('countryDetails').querySelector('.country-pop');pop.style.left='0px';const rect=pop.getBoundingClientRect();if(rect.right>window.innerWidth-10)pop.style.left=(window.innerWidth-10-rect.right)+'px';
}};
$('countrySearch').oninput=renderCountries;
$('allCountries').onclick=()=>{draftCountries.clear();syncDraft();};
$('applyCountries').onclick=()=>{selectedCountries.clear();if(draftCountries.size<info.countryList.length)draftCountries.forEach(c=>selectedCountries.add(c));updateCountrySummary();$('countryDetails').open=false;if(selectedCountries.size===1&&+$('resolution').value>=1)$('resolution').value='.25';requestSelection();};
$('from').onchange=()=>{if(+$('from').value>+$('to').value)$('to').value=$('from').value;requestSelection();};
$('to').onchange=()=>{if(+$('to').value<+$('from').value)$('from').value=$('to').value;requestSelection();};
$('resetFilter').onclick=()=>{if(!info)return;selectedCountries.clear();draftCountries.clear();$('countryDetails').open=false;$('countrySearch').value='';renderCountries();$('from').value=info.min;$('to').value=info.max;$('resolution').value='1';requestSelection();};
$('resolution').onchange=requestSelection;$('liferMode').onchange=requestSelection;$('heatMode').onchange=()=>renderMaps();$('limit').onchange=requestSelection;$('liferSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(requestSelection,220);};$('photos').onchange=()=>{galleryKey='';if(selection)renderGallery();};$('countryDetail').onchange=requestDetail;
function requestSelection(){if(!info)return;$('selected').textContent='Selectie berekenen…';worker.postMessage({type:'select',id:++resultId,from:+$('from').value,to:+$('to').value,countries:[...selectedCountries],resolution:+$('resolution').value,liferMode:$('liferMode').value,search:$('liferSearch').value.trim(),limit:+$('limit').value});}
function requestDetail(){if(info&&$('countryDetail').value)worker.postMessage({type:'detail',id:++detailId,country:$('countryDetail').value,from:+$('from').value,to:+$('to').value});else{detailId++;detailRows=[];page=0;renderDetail();}}
function table(headers,rows){const wrap=el('div','tablewrap'),t=el('table'),head=el('thead'),tr=el('tr');headers.forEach(h=>tr.append(el('th','',h)));head.append(tr);const b=el('tbody');for(const r of rows){const row=el('tr');r.forEach(v=>row.append(el('td','',v)));b.append(row);}t.append(head,b);wrap.append(t);return wrap;}
function bars(node,values,end=true){const max=Math.max(1,...values.map(v=>v[1]));const g=el('div','bargrid');g.style.minWidth=(values.length*32+12)+'px';for(const [year,val] of values){const c=el('div','barcol'),b=el('button','bar');b.style.height=(val/max*100)+'%';b.style.minHeight=val?'2px':'1px';b.title=year+': '+nf(val)+' soorten';b.setAttribute('aria-label',b.title);b.append(el('span','barvalue',nf(val)));c.append(b,el('span','year',year));g.append(c);}node.replaceChildren(g);if(end)node.scrollLeft=node.scrollWidth;}
function hbars(node,vals){if(!vals.length){node.replaceChildren(el('div','empty','Geen soorten in deze selectie.'));return;}let max=vals[0][1];node.replaceChildren(...vals.map(([label,n])=>{const r=el('div','hbar'),t=el('div','htrack'),f=el('div','hfill');f.style.width=(100*n/max)+'%';t.append(f);r.append(el('span','',label),t,el('strong','',nf(n)));return r;}));}
function renderTax(){$('taxNote').textContent=nf(info.reference)+' soorten in de referentielijst · '+nf(selection.matched)+' van jouw soorten gekoppeld · '+nf(selection.unmatched)+' niet gekoppeld.';
 const max=Math.max(...selection.taxonomy.map(g=>g.total)),grid=el('div','circlegrid');
 for(const g of selection.taxonomy){const c=el('div','taxcard'),circle=el('div','taxcircle'),label=el('div','taxtext'),p=g.seen/g.total*100;c.style.setProperty('--size',Math.max(14,150*Math.sqrt(g.total/max)).toFixed(1));c.style.setProperty('--pct',p+'%');circle.title=g.name+': '+nf(g.seen)+' / '+nf(g.total)+' · '+p.toFixed(1)+'%';label.append(el('strong','',g.name),el('span','',nf(g.seen)+' / '+nf(g.total)+' · '+Math.round(p)+'%'));c.append(circle,label);grid.append(c);}
 $('circles').replaceChildren(grid);$('taxTable').replaceChildren(table(['Orde / familie','Wereldtotaal','Gezien','% gezien'],selection.taxonomy.map(g=>[g.name,nf(g.total),nf(g.seen),(100*g.seen/g.total).toFixed(1).replace('.',',')+'%'])));
}
function renderDetail(){const per=50,start=page*per;$('detailTable').replaceChildren(table(['Engelse naam','Wetenschappelijke naam','Eerste in selectie','Eerste in land ooit','Locatie'],detailRows.slice(start,start+per).map(r=>[r.c,r.s,date(r.d),date(r.firstCountry),r.l])));
 const prev=el('button','','‹ Vorige'),next=el('button','','Volgende ›');prev.disabled=page===0;next.disabled=start+per>=detailRows.length;prev.onclick=()=>{page--;renderDetail();};next.onclick=()=>{page++;renderDetail();};$('detailPager').replaceChildren(prev,el('span','muted',detailRows.length?nf(start+1)+'–'+nf(Math.min(start+per,detailRows.length))+' van '+nf(detailRows.length):'Geen soorten'),next);}
function renderSelection(){let s=selection,from=+$('from').value,to=+$('to').value,regional=$('liferMode').value==='regional'&&selectedCountries.size>0;
 const scope=geographicSummary(selectedCountries)+(selectedCountries.size>2?' · '+selectedCountries.size+' landen':'');
 const kind=regional?'Regionale':'Wereldwijde';
 $('selected').textContent=scope+' · '+from+(from===to?'':'–'+to)+' · '+nf(s.selected)+' soortregels';
 $('filterExplanation').textContent='Alle overzichten volgen deze selectie. '+(regional?'Regionale lifers: eerste waarneming ooit binnen de gekozen landen samen.':'Wereldwijde lifers: eerste waarneming ooit, ook buiten de gekozen landen.')+' Alleen eerste waarnemingen binnen de gekozen periode tellen als lifer.';
 $('liferExplanation').textContent=kind+' lifers in de selectie, nieuwste eerst.';
 $('metrics').replaceChildren(...[[s.species,'Unieke soorten in selectie'],[s.selected,'Waarnemingsregels op soortniveau'],[s.countryCount,'Landen / gebieden'],[s.newest,kind+' lifers '+to]].map(([n,l])=>{const c=el('div','metric');c.append(el('strong','',nf(n)),el('span','',l));return c;}));
 $('growthNote').textContent=nf(s.species)+' soorten gezien in '+from+'–'+to;bars($('growth'),s.growth,true);renderTax();
 $('newNote').textContent=nf(s.years.reduce((a,r)=>a+r[1],0))+' '+kind.toLowerCase()+' lifers in de selectie';$('annualNote').textContent=nf(Math.max(0,...s.years.map(r=>r[2])))+' soorten in het beste jaar';bars($('newChart'),s.years.map(r=>[r[0],r[1]]));bars($('annualChart'),s.years.map(r=>[r[0],r[2]]));hbars($('regions'),s.region);$('countryRanking').replaceChildren(table(['Land','Soorten'],s.country.map(r=>[r[1],nf(r[2])])));
 const old=$('countryDetail').value;options($('countryDetail'),s.country.map(x=>[x[0],x[1]]));if(s.country.some(x=>x[0]===old))$('countryDetail').value=old;requestDetail();renderMaps();renderGallery();}
function rgb(a,b,t){return 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(',')+')';}
function heatColor(t){const c=[[255,237,211],[255,188,100],[244,123,32],[201,52,19],[101,0,11]],x=Math.min(3.99999,Math.max(0,t*4)),i=Math.floor(x);return rgb(c[i],c[i+1],x-i);}
function createMap(node,kind){
 const root=svg('svg',{viewBox:'0 0 360 180',role:'group','aria-label':kind==='country'?'Wereldkaart soorten per land':'Interactieve heatmap'}),base=svg('g'),provinces=svg('g',{'pointer-events':'none'}),overlay=svg('g'),labels=svg('g',{'pointer-events':'none'});root.append(base,provinces,overlay,labels);
 const tools=el('div','maptools'),foot=el('div','mapInfo'),hint=el('span','','Tik op een land of rastercel.'),legend=el('span','legend');foot.append(hint,legend);let box=[0,0,360,180],gesture=null,moved=false,points=new Map(),lastProvinceKey='';
 const clamp=()=>{box[0]=Math.max(0,Math.min(360-box[2],box[0]));box[1]=Math.max(0,Math.min(180-box[3],box[1]));};
 const visible=(b)=>b&&b[0]<box[0]+box[2]&&b[2]>box[0]&&b[1]<box[1]+box[3]&&b[3]>box[1];
 function decorate(){
  const scale=Math.min(root.clientWidth/box[2],root.clientHeight/box[3])||1,fs=11/scale;
  const local=box[2]<55?regionsMap.filter(r=>visible(r[4])):[],key=local.map(r=>r[0]+r[1]).join('|');
  if(key!==lastProvinceKey){lastProvinceKey=key;provinces.replaceChildren(...local.map(r=>svg('path',{d:r[2],fill:'none',stroke:'#9baea9','stroke-width':.55,'vector-effect':'non-scaling-stroke'})));}
  labels.replaceChildren();let occupied=[];
  const candidates=[...world.filter(r=>visible(r[4])).map(r=>[r,r[0]&&info?.countryList.find(c=>c[0]===r[0])?.[1]||r[1],true]),...local.map(r=>[r,r[1],false])].sort((a,b)=>{if(a[2]!==b[2])return a[2]?-1:1;const area=r=>(r[4][2]-r[4][0])*(r[4][3]-r[4][1]);return area(b[0])-area(a[0]);});
  for(const [r,n,country] of candidates){if(!n||!r[3])continue;const [x,y]=r[3],w=fs*n.length*.51,h=fs*1.3,rect=[x-w/2,y-h/2,x+w/2,y+h/2];if(x<box[0]+w/2||x>box[0]+box[2]-w/2||y<box[1]+h||y>box[1]+box[3]-h)continue;if(occupied.some(v=>v[0]<rect[2]+fs&&v[2]>rect[0]-fs&&v[1]<rect[3]&&v[3]>rect[1]))continue;if(!country&&box[2]>30)continue;occupied.push(rect);const t=svg('text',{x,y,'text-anchor':'middle','font-size':fs,'font-weight':country?650:400,fill:country?'#253f41':'#49605f',stroke:'#f8fbf8','stroke-width':fs*.27,'paint-order':'stroke', 'stroke-linejoin':'round'});t.textContent=n;labels.append(t);if(occupied.length>=45)break;}
 }
 const update=()=>{clamp();root.setAttribute('viewBox',box.join(' '));decorate();};
 const zoom=(f,fx=.5,fy=.5)=>{const w=Math.min(360,Math.max(.5,box[2]*f)),h=w/2;box=[box[0]+(box[2]-w)*fx,box[1]+(box[3]-h)*fy,w,h];update();};
 function fit(bounds){if(!bounds?.length){box=[0,0,360,180];update();return;}const [x0,y0,x1,y1]=bounds.reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])],[360,180,0,0]);const w=Math.min(360,Math.max(2,(x1-x0)*1.24,(y1-y0)*2.48));box=[(x0+x1-w)/2,(y0+y1-w/2)/2,w,w/2];update();}
 for(const [txt,fn,aria] of [['+',()=>zoom(.5),'Zoom in'],['−',()=>zoom(2),'Zoom uit'],['Wereld',()=>fit([]),'Hele wereld']]){const b=el('button','',txt);b.setAttribute('aria-label',aria);b.onclick=fn;tools.append(b);}
 function snapshot(){const p=[...points.values()];if(!p.length){gesture=null;return;}gesture={b:[...box],cx:p.reduce((s,v)=>s+v.x,0)/p.length,cy:p.reduce((s,v)=>s+v.y,0)/p.length,dist:p.length>1?Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y):0};}
 root.addEventListener('pointerdown',e=>{if(!points.size)moved=false;points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size>1)moved=true;snapshot();});
 root.addEventListener('pointermove',e=>{if(!points.has(e.pointerId)||!gesture)return;points.set(e.pointerId,{x:e.clientX,y:e.clientY});const p=[...points.values()],cx=p.reduce((s,v)=>s+v.x,0)/p.length,cy=p.reduce((s,v)=>s+v.y,0)/p.length;const dx=cx-gesture.cx,dy=cy-gesture.cy;if(Math.abs(dx)+Math.abs(dy)>4||p.length>1)moved=true;if(!moved)return;try{root.setPointerCapture(e.pointerId);}catch(_){}const b=gesture.b,rect=root.getBoundingClientRect(),scale=Math.min(rect.width/b[2],rect.height/b[3]),dist=p.length>1?Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y):0,ratio=dist&&gesture.dist?gesture.dist/dist:1,w=Math.min(360,Math.max(.5,b[2]*ratio)),h=w/2,fx=(gesture.cx-rect.left-(rect.width-b[2]*scale)/2)/(b[2]*scale),fy=(gesture.cy-rect.top-(rect.height-b[3]*scale)/2)/(b[3]*scale);box=[b[0]+(b[2]-w)*fx-dx/scale*w/b[2],b[1]+(b[3]-h)*fy-dy/scale*w/b[2],w,h];update();});
 const end=e=>{points.delete(e.pointerId);snapshot();};root.addEventListener('pointerup',end);root.addEventListener('pointercancel',end);root.addEventListener('lostpointercapture',end);
 root.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoom(e.deltaY>0?1.3:.77);}},{passive:false});
 node.replaceChildren(root,tools,foot);
 const paths=new Map();for(const [code,n,path] of world){const p=svg('path',{d:path,fill:kind==='country'?'#dce4da':'#f3f1e7','fill-rule':'evenodd',tabindex:'0'});p.dataset.code=code;const title=svg('title');title.textContent=n;p.append(title);p.onclick=()=>{if(!moved)hint.textContent=title.textContent;};p.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();hint.textContent=title.textContent;}};base.append(p);if(!paths.has(code))paths.set(code,[]);paths.get(code).push(p);}
 update();if(window.ResizeObserver)new ResizeObserver(decorate).observe(root);return {root,paths,overlay,hint,legend,fit,decorate,wasMoved:()=>moved};
}
function renderMaps(){if(!world.length||!selection)return;const s=selection;if(!mapA){mapA=createMap($('countryMap'),'country');mapB=createMap($('heatMap'),'heat');}
 const counts=new Map(s.country.map(([c,n,v])=>[c,[n,v]]));const max=Math.max(1,...s.country.map(x=>x[2]));
 for(const [code,paths] of mapA.paths){const v=counts.get(code)|| (code==='GB'?counts.get('UK'):null);for(const p of paths){p.setAttribute('fill',v?rgb([240,247,187],[8,83,48],Math.sqrt(v[1]/max)):'#d4dfd4');const t=p.querySelector('title');const original=world.find(w=>w[0]===code)?.[1]||code;t.textContent=v?v[0]+': '+nf(v[1])+' soorten':original+': 0 soorten';p.setAttribute('aria-label',t.textContent);}}
 mapA.overlay.replaceChildren();
 for(const [code,n,count,loc] of s.country){if(!loc||mapA.paths.has(code)||(code==='UK'&&mapA.paths.has('GB')))continue;const [lon,lat]=loc;const marker=svg('circle',{cx:lon+180,cy:90-lat,r:1.6,fill:rgb([240,247,187],[8,83,48],Math.sqrt(count/max)),stroke:'#174f38','stroke-width':.5,'vector-effect':'non-scaling-stroke',tabindex:'0'});const label=n+': '+nf(count)+' soorten (gebied zonder eigen kaartvlak)';const t=svg('title');t.textContent=label;marker.append(t);marker.setAttribute('aria-label',label);marker.onclick=()=>mapA.hint.textContent=label;marker.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();mapA.hint.textContent=label;}};mapA.overlay.append(marker);}
 mapA.hint.textContent='Tik op een land voor het aantal soorten.';showLegend(mapA,max,'#eff7bb','#085330','soorten');
 const mode=$('heatMode').value,index=mode==='records'?3:2,unit=mode==='records'?'waarnemingsregels':'soorten',hm=s.heat.reduce((m,r)=>Math.max(m,r[index]),1),res=s.resolution;mapB.overlay.replaceChildren();
 $('heatExplanation').textContent=mode==='records'?'Aantal waarnemingsregels op soortniveau per rastercel.':'Aantal verschillende soorten per rastercel.';
 const fragment=document.createDocumentFragment();
 for(const [lon,lat,n,count] of s.heat){const v=mode==='records'?count:n,r=svg('rect',{x:lon+180-res/2,y:90-lat-res/2,width:res,height:res,fill:heatColor(hm===1?0:Math.log(v)/Math.log(hm)),opacity:.88,rx:res*.07,stroke:'#fff8e9','stroke-width':.25,'vector-effect':'non-scaling-stroke',tabindex:'0'});const title=svg('title');title.textContent=nf(n)+' soorten · '+nf(count)+' waarnemingsregels · '+lat.toFixed(2)+'°, '+lon.toFixed(2)+'°';r.append(title);r.setAttribute('aria-label',title.textContent);r.style.cursor='pointer';r.onclick=()=>{if(!mapB.wasMoved())mapB.hint.textContent=title.textContent;};r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();mapB.hint.textContent=title.textContent;}};fragment.append(r);}
 mapB.overlay.append(fragment);showLegend(mapB,hm,'#ffedd3','#65000b',unit,true);mapB.hint.textContent=s.heat.length?nf(s.heat.length)+' rastercellen · tik voor details':'Geen geldige coördinaten in deze selectie.';
 const fitKey=[...selectedCountries].sort().join(',')||'world';if(fitKey!==lastFitKey){lastFitKey=fitKey;const boxes=world.filter(r=>selectedCountries.has(r[0])||(r[0]==='GB'&&selectedCountries.has('UK'))).map(r=>r[4]).filter(Boolean);if(selectedCountries.size)for(const [lon,lat] of s.heat)boxes.push([lon+180-res/2,90-lat-res/2,lon+180+res/2,90-lat+res/2]);mapA.fit(boxes);mapB.fit(boxes);}
}
function showLegend(map,max,a,b,unit='soorten',log=false){const grad=el('i');grad.style.background=log?'linear-gradient(to right,#ffedd3,#ffbc64,#f47b20,#c93413,#65000b)':'linear-gradient(to right,'+a+','+b+')';map.legend.replaceChildren(el('span','','1'),grad,el('span','',nf(max)+' '+unit+(log?' · log-schaal':'')));}
fetch('data/world-detail.json').then(r=>{if(!r.ok)throw Error();return r.json();}).catch(()=>fetch('data/world.json').then(r=>r.json())).then(data=>{world=data;renderMaps();}).catch(()=>{for(const id of ['countryMap','heatMap'])$(id).textContent='Kaartbestand kon niet worden geladen. Gebruik de tabellen voor de aantallen.';});
fetch('data/regions-map.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{regionsMap=data;mapA?.decorate();mapB?.decorate();}).catch(()=>{});
let observer,photoQueue=[],active=0,photoGeneration=0;
function renderGallery(){const {lifers,liferCount}=selection;$('liferCount').textContent=nf(liferCount)+' gevonden';const key=JSON.stringify(lifers.map(r=>[r.s,r.d,r.l,r.country]))+$('photos').checked;if(key===galleryKey)return;galleryKey=key;photoGeneration++;photoQueue=[];observer?.disconnect();const g=$('gallery');g.replaceChildren();if(!lifers.length){g.append(el('div','empty','Geen lifers gevonden.'));return;}const generation=photoGeneration;
 observer=new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting){observer.unobserve(e.target);photoQueue.push(e.target._task);pump();}}},{rootMargin:'150px'});
 for(const r of lifers){const card=el('article','bird'),photo=el('div','photo',$('photos').checked?'Foto laden wanneer zichtbaar…':'Foto’s uitgeschakeld'),body=el('div','birdbody'),at=el('small'),link=el('a','','Zoek op iNaturalist');link.href='https://www.inaturalist.org/search?q='+encodeURIComponent(r.s);link.target='_blank';link.rel='noopener';body.append(el('strong','',r.c),el('em','',r.s),el('small','',date(r.d)+' · '+(info.countryList.find(c=>c[0]===r.country)?.[1]||r.country)+' · '+r.l),at,link);card.append(photo,body);g.append(card);
 if($('photos').checked){photo._task={r,photo,at,link,generation};observer.observe(photo);}}
}
function pump(){while(active<3&&photoQueue.length){const t=photoQueue.shift();active++;getPhoto(t).finally(()=>{active--;pump();});}}
async function getPhoto({r,photo,at,link,generation}){if(generation!==photoGeneration)return;let p=null;const key='bird-photo:'+r.s;try{const cached=JSON.parse(localStorage.getItem(key)||'null');if(cached&&Date.now()-cached.time<14*86400000)p=cached.data;}catch(e){}
 try{if(!p){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);let response;try{response=await fetch('https://api.inaturalist.org/v1/taxa?q='+encodeURIComponent(r.s)+'&per_page=30&is_active=true',{signal:controller.signal});}finally{clearTimeout(timeout);}if(!response.ok)throw Error();const v=await response.json(),t=v.results.find(t=>t.rank==='species'&&t.name.toLowerCase()===r.s.toLowerCase());if(t?.default_photo){p={url:t.default_photo.medium_url||t.default_photo.url,at:t.default_photo.attribution||'iNaturalist',id:t.id};try{localStorage.setItem(key,JSON.stringify({time:Date.now(),data:p}));}catch(e){}}}
 if(generation!==photoGeneration)return;if(!p?.url)throw Error();const img=el('img');img.alt=r.c;img.loading='lazy';img.src=p.url;img.onerror=()=>photo.replaceChildren(document.createTextNode('Foto niet beschikbaar'));photo.replaceChildren(img);at.textContent='Foto: '+p.at;link.href='https://www.inaturalist.org/taxa/'+p.id;link.textContent='Bekijk foto op iNaturalist';
 }catch(e){if(generation===photoGeneration)photo.textContent='Geen gecontroleerde iNaturalist-foto beschikbaar';}}
boot();

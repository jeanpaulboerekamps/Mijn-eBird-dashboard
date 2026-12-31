'use strict';
importScripts('vendor/pako.js');
const decoder=new TextDecoder();
function csv(text, consume){
 let row=[],start=0,quoted=false,parts='',i=0;
 text=text.replace(/^\uFEFF/,'');
 for(;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   if(quoted && text[i+1]==='"'){parts+=text.slice(start,i)+'"';i++;start=i+1;}
   else if(quoted){parts+=text.slice(start,i);quoted=false;start=i+1;}
   else if(i===start){quoted=true;start=i+1;}
  }else if(!quoted&&(c===','||c==='\n'||c==='\r')){
   row.push(parts+text.slice(start,i));parts='';
   if(c!==','){consume(row);row=[];if(c==='\r'&&text[i+1]==='\n')i++;}
   start=i+1;
  }
 }
 if(quoted)throw Error('CSV bevat een onafgesloten aanhalingsteken.');
 if(start<text.length||row.length){row.push(parts+text.slice(start));consume(row);}
}
async function unzip(buffer){
 const a=new Uint8Array(buffer),d=new DataView(buffer);
 let e=-1;for(let i=a.length-22;i>=Math.max(0,a.length-65557);i--)if(d.getUint32(i,true)===0x06054b50){e=i;break;}
 if(e<0)throw Error('Ongeldig ZIP-bestand.');
 let off=d.getUint32(e+16,true),n=d.getUint16(e+10,true);
 for(let i=0;i<n;i++){
  if(d.getUint32(off,true)!==0x02014b50)throw Error('ZIP-directory is beschadigd.');
  const method=d.getUint16(off+10,true),flags=d.getUint16(off+8,true),size=d.getUint32(off+20,true),uncompressed=d.getUint32(off+24,true),len=d.getUint16(off+28,true),extra=d.getUint16(off+30,true),comment=d.getUint16(off+32,true),local=d.getUint32(off+42,true);
  const name=decoder.decode(a.subarray(off+46,off+46+len));off+=46+len+extra+comment;
  if(!/\.csv$/i.test(name)||name.startsWith('__MACOSX/'))continue;
  if(flags&1)throw Error('Versleutelde ZIP-bestanden worden niet ondersteund.');
  if(uncompressed>250*1024*1024)throw Error('CSV is groter dan 250 MB.');
  if(d.getUint32(local,true)!==0x04034b50)throw Error('ZIP-header is beschadigd.');
  const pos=local+30+d.getUint16(local+26,true)+d.getUint16(local+28,true);
  const bytes=a.subarray(pos,pos+size);let result;
  if(method===0)result=bytes;else if(method===8){result=pako.inflateRaw(bytes);}else throw Error('Onbekende ZIP-compressie.');
  if(result.length!==uncompressed)throw Error('CSV in ZIP heeft een onjuiste lengte.');
  return decoder.decode(result);
 }
 throw Error('Geen CSV gevonden in ZIP.');
}
const binomial=/^[A-Z][a-zA-Z-]+ [a-z][a-zA-Z-]+$/;
const bad=/\b(?:sp\.|spp\.|group\b|hybrid\b|intergrade\b|slash\b|domestic type\b)|[/×]/i;
const regions={
 'Midden-Amerika & Cariben':'MX BZ GT SV HN NI CR PA CU JM HT DO PR BS BB TT GD LC VC AG KN DM AW CW BQ SX MF GP MQ KY TC VG VI BM AI MS BL',
 'Zuid-Amerika':'CO VE GY SR GF EC PE BO BR PY UY AR CL FK',
 'Noord-Amerika':'CA US GL PM',
 'Europa':'AL AD AT BY BE BA BG HR CY CZ DK EE FO FI FR DE GI GR GG HU IS IE IM IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE CH UA GB UK VA',
 'Afrika':'DZ AO BJ BW BF BI CV CM CF TD KM CG CD DJ EG GQ ER SZ ET GA GM GH GN GW CI KE LS LR LY MG MW ML MR MU YT MA MZ NA NE NG RE RW SH ST SN SC SL SO ZA SS SD TZ TG TN UG EH ZM ZW',
 'Azië':'AF AM AZ BH BD BT BN KH CN GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE',
 'Oceanië':'AS AU CK FJ PF GU KI MH FM NR NC NZ NU NF MP PW PG PN WS SB TK TO TV VU WF'
};
const regMap=new Map(Object.entries(regions).flatMap(([k,v])=>v.split(' ').map(c=>[c,k])));
const cname=new Intl.DisplayNames(['nl'],{type:'region',fallback:'code'});
function name(c){return c==='ZZ'?'Onbekend land':c==='UK'?'Verenigd Koninkrijk':cname.of(c);}
let taxByName,taxByCode,taxSpecies,rows=[],first=[],overall=null,sourceName='',countryList=[];
function readTax(text){
 const nm=new Map(),code=new Map(),species=new Map();let h;
 csv(text,r=>{if(!h){h=Object.fromEntries(r.map((v,i)=>[v,i]));for(const k of ['CATEGORY','SCI_NAME','SPECIES_CODE','REPORT_AS','ORDER','FAMILY','PRIMARY_COM_NAME'])if(!(k in h))throw Error('Taxonomie mist '+k);return;}
 const t={cat:r[h.CATEGORY],s:r[h.SCI_NAME],code:r[h.SPECIES_CODE],report:r[h.REPORT_AS],o:r[h.ORDER],f:r[h.FAMILY],c:r[h.PRIMARY_COM_NAME]};
 if(!nm.has(t.s))nm.set(t.s,t);
 if(t.cat==='species'){if(!code.has(t.code))code.set(t.code,t);if(t.s&&binomial.test(t.s)&&t.o&&t.f&&!species.has(t.s))species.set(t.s,t);}
 });return [nm,code,species];
}
function dateISO(s){if(!s)return null;const t=s.trim();if(/^\d{4}-\d{2}-\d{2}$/.test(t)){const d=new Date(t+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===t?t:null;}const dt=new Date(t);return Number.isFinite(+dt)?dt.toISOString().slice(0,10):null;}
function processData(text,filename,tax){
 const [nm,code,species]=tax;let h,valid=0,latest='',next=[],unknown=new Map();
 csv(text,r=>{if(!h){h=Object.fromEntries(r.map((v,i)=>[v,i]));for(const k of ['Scientific Name','Common Name','Date','State/Province'])if(!(k in h))throw Error('Geen herkenbare eBird-export: '+k+' ontbreekt.');return;}
 const s=(r[h['Scientific Name']]||'').trim(),date=dateISO(r[h.Date]);if(!s||!date)return;
 valid++;if(date>latest)latest=date;
 const c=r[h['Common Name']]||'',t=nm.get(s),canonical=t?code.get(t.cat==='species'?t.code:['issf','form'].includes(t.cat)?t.report:''):null;
 if(!canonical&&(t||!binomial.test(s)||bad.test(c)))return;
 let country=(r[h['State/Province']]||'').split('-')[0].trim().toUpperCase()||'ZZ';if(!/^[A-Z]{2}$/.test(country))country='ZZ';
 const lat=r[h.Latitude]?.trim(),lon=r[h.Longitude]?.trim();
 const item={s:canonical?.s||s,c:canonical?.c||c,d:date,y:+date.slice(0,4),country,l:r[h.Location]||'',lat:lat?+lat:null,lon:lon?+lon:null};
 if(!canonical)unknown.set(item.s,item.c);
 next.push(item);
 });
 if(!next.length)throw Error('Geen telbare soorten gevonden.');
 next.sort((a,b)=>a.d.localeCompare(b.d));
 const seen=new Set(),firsts=[],countries=new Set(),totals=new Map();
 for(const r of next){countries.add(r.country);if(!seen.has(r.s)){seen.add(r.s);firsts.push(r);totals.set(r.y,(totals.get(r.y)||0)+1);}}
 const min=next[0].y,max=next[next.length-1].y,years=[];let total=0;
 for(let y=min;y<=max;y++){total+=totals.get(y)||0;years.push([y,total]);}
 const groups=new Map();let matched=0;
 for(const t of species.values()){const g=t.o.toLowerCase()==='passeriformes'?t.f:t.o;if(!groups.has(g))groups.set(g,{name:g,total:0,seen:0});let st=groups.get(g);st.total++;if(seen.has(t.s)){st.seen++;matched++;}}
 countryList=[...countries].sort((a,b)=>name(a).localeCompare(name(b),'nl')).map(c=>[c,name(c),regMap.get(c)||'Overig']);
 rows=next;first=firsts;sourceName=filename;taxByName=nm;taxByCode=code;taxSpecies=species;
 overall={source:filename,raw:valid,latest,count:next.length,species:seen.size,countries:[...countries].filter(c=>c!=='ZZ').length,min,max,newest:totals.get(max)||0,growth:years,countryList,unknown:[...unknown].map(([s,c])=>({s,c})),taxonomy:[...groups.values()],reference:species.size,matched,unmatched:seen.size-matched};
 return overall;
}
function add(m,k,s){if(!m.has(k))m.set(k,new Set());m.get(k).add(s);}
function select({from,to,countries=[],resolution=1,search='',limit=24,liferMode='regional'}){
 const choices=new Set(countries),inRegion=r=>!choices.size||choices.has(r.country),included=r=>r.y>=from&&r.y<=to&&inRegion(r);
 const annual=new Map(),newYear=new Map(),country=new Map(),region=new Map(),heat=new Map(),locations=new Map(),seen=new Set(),firstRegion=new Map(),growthYear=new Map();
 let selected=0,latest='';
 for(const r of rows){
  if(inRegion(r)&&!firstRegion.has(r.s))firstRegion.set(r.s,r);
  if(!included(r))continue;
  selected++;latest=r.d;
  if(!seen.has(r.s)){seen.add(r.s);growthYear.set(r.y,(growthYear.get(r.y)||0)+1);}
  add(annual,r.y,r.s);add(country,r.country,r.s);add(region,regMap.get(r.country)||'Overig',r.s);
  if(r.lat!==null&&r.lon!==null&&Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&Math.abs(r.lat)<=90&&Math.abs(r.lon)<=180){
   if(!locations.has(r.country))locations.set(r.country,[r.lon,r.lat]);
   let x=Math.min(Math.ceil(360/resolution)-1,Math.floor((r.lon+180)/resolution)),y=Math.min(Math.ceil(180/resolution)-1,Math.floor((r.lat+90)/resolution)),k=x+','+y;
   if(!heat.has(k))heat.set(k,{species:new Set(),count:0});
   const cell=heat.get(k);cell.species.add(r.s);cell.count++;
  }
 }
 const lifers=[],firsts=liferMode==='global'?first:firstRegion.values();
 for(const r of firsts){if(!included(r))continue;newYear.set(r.y,(newYear.get(r.y)||0)+1);if(!search||[r.s,r.c,r.l].some(v=>v.toLowerCase().includes(search.toLowerCase())))lifers.push(r);}
 const years=[],growth=[];let total=0;
 for(let y=from;y<=to;y++){years.push([y,newYear.get(y)||0,annual.get(y)?.size||0]);total+=growthYear.get(y)||0;growth.push([y,total]);}
 const groups=overall.taxonomy.map(g=>({...g,seen:0})),byGroup=new Map(groups.map(g=>[g.name,g]));let matched=0;
 for(const s of seen){const t=taxSpecies.get(s);if(t){const g=byGroup.get(t.o.toLowerCase()==='passeriformes'?t.f:t.o);if(g){g.seen++;matched++;}}}
 return {resolution,selected,species:seen.size,countryCount:[...country.keys()].filter(c=>c!=='ZZ').length,latest,newest:newYear.get(to)||0,growth,taxonomy:groups,matched,unmatched:seen.size-matched,years,country:[...country].map(([c,s])=>[c,name(c),s.size,locations.get(c)||null]).sort((a,b)=>b[2]-a[2]),region:[...region].map(([k,s])=>[k,s.size]).sort((a,b)=>b[1]-a[1]),heat:[...heat].map(([k,c])=>{let [x,y]=k.split(',').map(Number);return [-180+(x+.5)*resolution,-90+(y+.5)*resolution,c.species.size,c.count];}),lifers:lifers.slice().reverse().slice(0,limit),liferCount:lifers.length};
}
self.onmessage=async({data:m})=>{try{
 if(m.type==='load'){self.postMessage({type:'progress',message:'Taxonomie verwerken…'});const tax=taxByName?[taxByName,taxByCode,taxSpecies]:readTax(await (await fetch('data/taxonomy.csv')).text());self.postMessage({type:'progress',message:'eBird-waarnemingen uitpakken en koppelen…'});let buffer=m.buffer;if(!buffer){let r=await fetch('data/ebird.zip');if(!r.ok)throw Error('Geen standaardexport aanwezig. Kies een eigen eBird ZIP of CSV.');buffer=await r.arrayBuffer();}
 const txt=/\.zip$/i.test(m.name)?await unzip(buffer):decoder.decode(buffer);const info=processData(txt,m.name,tax);self.postMessage({type:'ready',info});}
 else if(m.type==='select'){self.postMessage({type:'selection',id:m.id,result:select(m)});}
 else if(m.type==='detail'){const seen=new Set(),historic=new Map(),out=[];for(const r of rows){if(r.country!==m.country)continue;if(!historic.has(r.s))historic.set(r.s,r.d);if(r.y>=(m.from??-Infinity)&&r.y<=(m.to??Infinity)&&!seen.has(r.s)){seen.add(r.s);out.push({...r,firstCountry:historic.get(r.s)});}}self.postMessage({type:'detail',id:m.id,rows:out});}
 }catch(e){self.postMessage({type:'error',message:e.message,operation:m.type,id:m.id});}};

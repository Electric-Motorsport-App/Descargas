const CONF={"api": "https://firestore.googleapis.com", "project": "electric-motorsport-app", "calendario": "https://raw.githubusercontent.com/Electric-Motorsport-App/Descargas/main/ranking/calendario.json", "version": "movil"};
// Lo mismo que src/Lineup.cs, paso a paso: al móvil y a la app les tiene que salir el mismo planning. MobileTests lo compara.
const TEAMS=['Blue','Red','Yellow'],LEVEL=p=>p.rating>0?p.rating:1000,ord=(a,b)=>a<b?-1:a>b?1:0,HOUR=36e5,MIN=6e4;
const strong=(a,b)=>LEVEL(b)-LEVEL(a)||ord(a.id,b.id),even=x=>{const r=Math.round(x);return Math.abs(x%1)===.5&&r%2?r-1:r},minBy=(l,k)=>l.reduce((a,x)=>a===null||k(x)<k(a)?x:a,null),sum=(l,k)=>l.reduce((a,x)=>a+k(x),0);
const long=m=>m<60?`${m} min`:m%60===0?`${m/60} h`:`${Math.floor(m/60)} h ${m%60} min`;
const hoursOf=(from,minutes)=>{const l=[];for(let h=Math.floor(from/HOUR),to=Math.floor((from+minutes*MIN-1000)/HOUR);h<=to;h++)l.push(h);return l};

/** race: {minutes,classes,minDrivers,slots(ms, en orden),special}. going: [{id,name,rating,classes,no:Set,yes:Set}]. fixes: equipo a {class,slot,delay,stints}. since en ms. */
function reparte(race,going,seats,fixes,since){
 const all=[...going].sort(strong);if(!all.length)return {teams:[],out:[],problem:''};
 const team=Object.fromEntries(TEAMS.map(t=>[t,[]])),cls={};
 for(const p of all)team[seats[p.id]]?.push(p);
 let free=all.filter(p=>!TEAMS.some(t=>team[t].includes(p)));
 const need=Math.max(race.minDrivers,2),wanted=Math.max(need,race.minutes>=1200?4:race.minutes>=480?3:2);
 let cars=Math.min(3,Math.max(1,Math.round(all.length/wanted)));while(cars>1&&all.length<cars*need)cars--;
 let left=cars;
 for(const t of TEAMS){
  const mine=team[t],set=race.classes.includes(fixes[t]?.class)?fixes[t].class:null;
  if(!mine.length&&(left<=0||!free.length))continue;
  const size=left>0?Math.max(mine.length,Math.ceil((free.length+mine.length)/left)):mine.length;
  const best=(set?[set]:race.classes).map((name,i)=>{const join=free.filter(p=>p.classes.includes(name)).slice(0,Math.max(0,size-mine.length));
   return {name,i,join,k:[+(mine.length+join.length>=Math.min(need,all.length)),mine.filter(p=>p.classes.includes(name)).length,sum(join,LEVEL),all.filter(p=>p.classes.includes(name)).length]}})
   .sort((a,b)=>b.k[0]-a.k[0]||b.k[1]-a.k[1]||b.k[2]-a.k[2]||b.k[3]-a.k[3]||a.i-b.i)[0];
  if(!(mine.length+best.join.length))continue;
  cls[t]=best.name;mine.push(...best.join);free=free.filter(p=>!best.join.includes(p));left--;
 }
 while(free.length){
  const p=free.find(p=>TEAMS.some(t=>t in cls&&p.classes.includes(cls[t])&&team[t].length<16));
  if(p){const t=minBy(TEAMS.filter(t=>t in cls&&p.classes.includes(cls[t])&&team[t].length<16),t=>team[t].length);team[t].push(p);free=free.filter(x=>x!==p);continue}
  const g=minBy(race.classes.map(c=>({c,l:free.filter(p=>p.classes.includes(c))})),x=>-x.l.length),empty=TEAMS.find(t=>!(t in cls));
  if(!g||g.l.length<need||!empty)break;
  const f=fixes[empty]?.class;cls[empty]=f&&race.classes.includes(f)&&g.l.every(p=>p.classes.includes(f))?f:g.c;team[empty].push(...g.l);free=free.filter(p=>!g.l.includes(p));
 }
 return {teams:TEAMS.filter(t=>t in cls).map(t=>car(race,t,cls[t],team[t].sort(strong),fixes[t]||{},since)),out:free.map(p=>p.id),problem:all.length<race.minDrivers?`Hacen falta ${race.minDrivers} pilotos como mínimo`:''};
}
function car(race,name,cls,crew,fix,since){
 const delay=fix.delay??(race.special?45:0);let slot,stints;
 if(fix.slot!=null){slot=fix.slot;stints=fix.stints??share(race.minutes,crew,slot+delay*MIN).stints}
 else{let open=race.slots.filter(x=>x>since);if(!open.length)open=race.slots;const best=minBy(open.map(x=>({x,r:share(race.minutes,crew,x+delay*MIN)})),x=>x.r.cost);slot=best.x;stints=fix.stints??best.r.stints}
 return {team:name,class:cls,drivers:crew.map(p=>p.id),slot:new Date(slot).toISOString().replace('.000Z','Z'),delay,stints,byHand:fix.stints!=null,warnings:check(race,cls,crew,stints,slot+delay*MIN)};
}
function check(race,cls,crew,stints,start){
 const bad=[],total=sum(stints,x=>x.minutes),clash=new Set();let at=0;
 if(crew.length<race.minDrivers)bad.push(`Faltan pilotos: el mínimo son ${race.minDrivers}`);
 for(const p of crew)if(!p.classes.includes(cls))bad.push(`${p.name} no ha dicho que corra en ${cls}`);
 if(total<race.minutes)bad.push(`Quedan ${long(race.minutes-total)} sin piloto`);
 if(total>race.minutes)bad.push(`Sobran ${long(total-race.minutes)}`);
 for(const x of stints){const p=crew.find(p=>p.id===x.driver),k=p?p.id:'?';
  if((!p||hoursOf(start+at*MIN,x.minutes).some(h=>p.no.has(h)))&&!clash.has(k)){clash.add(k);bad.push(p?`${p.name} conduce a una hora que no puede`:'Hay un relevo de alguien que ya no va en este coche')}
  at+=x.minutes}
 if(crew.length>1)for(const p of crew)if(sum(stints.filter(x=>x.driver===p.id),x=>x.minutes)*4*crew.length<race.minutes)bad.push(`${p.name} no llega al mínimo que pide iRacing a cada piloto`);
 return bad;
}
function share(minutes,crew,start){
 const n=minutes>=300?even(minutes/60):4,m=crew.length,ideal=n/m,most=m===1?n:n>=6&&m===2?3:2,blocks=[],no=[];
 for(let i=0,at=0;i<n;i++){const b=Math.floor(minutes*(i+1)/n)-Math.floor(minutes*i/n),h=hoursOf(start+at*MIN,b);blocks.push(b);at+=b;no.push(crew.map(p=>h.some(x=>p.no.has(x))?1000:h.some(x=>p.yes.has(x))?-14:0))}
 let now=[{back:null,driver:-1,run:0,done:Array(m).fill(0),last:Array(m).fill(-99),cost:0}];
 for(let i=0;i<n;i++){const next=new Map();
  for(const p of now)for(let d=0;d<m;d++){
   const same=d===p.driver,run=same?p.run+1:1;let c=p.cost+no[i][d]+6*(2*(p.done[d]-ideal)+1);
   if(run>most)c+=8*(run-most);
   if(!same&&p.driver>=0){c+=1;if(p.run===1&&n>2)c+=3;if(i-p.last[d]<=2)c+=2}
   if(i===n-1&&run===1&&n>2)c+=3;
   const done=[...p.done];done[d]++;const key=d+','+run+':'+done.join(','),had=next.get(key);
   if(!had||c<had.cost-1e-9){const last=[...p.last];last[d]=i;next.set(key,{back:p,driver:d,run,done,last,cost:c})}}
  now=[...next].sort((a,b)=>a[1].cost-b[1].cost||ord(a[0],b[0])).slice(0,400).map(x=>x[1])}
 let e=minBy(now,p=>p.cost+50*p.done.filter(x=>x===0).length);const cost=Math.round(e.cost*1e6)/1e6,order=[];
 for(let i=n-1;i>=0;i--){order[i]=e.driver;e=e.back}
 const stints=[];order.forEach((d,i)=>{const id=crew[d].id;if(stints.at(-1)?.driver===id)stints.at(-1).minutes+=blocks[i];else stints.push({driver:id,minutes:blocks[i]})});
 return {stints,cost};
}

// Lo mismo que src/Crew.cs, en el navegador: lee y escribe la misma lista de cambios cifrada, con la clave que sale del código del equipo.
const GOOD=/^(piloto\/[a-f0-9]{8}|(voto|sitio)\/[\p{L}\p{N}_-]{1,90}\/[a-f0-9]{8}|(equipo|resultado|parcial)\/[\p{L}\p{N}_-]{1,90}\/(Blue|Red|Yellow)|sala\/[\p{L}\p{N}_-]{1,90}\/\d{1,12})$/u,PAGE=300,LISTA=1,MAX=6000;
const b64=u=>{let s='';for(const b of u)s+=String.fromCharCode(b);return btoa(s)},un64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0)),hex=u=>[...u].map(x=>x.toString(16).padStart(2,'0')).join(''),bytes=t=>new TextEncoder().encode(t),newId=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const tidy=c=>c.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,24);
// Firestore quita los ceros del final: con todos los decimales, el orden de los textos es el de las horas.
const stamp=t=>{const [a,b='']=t.replace(/Z$/,'').split('.');return a+'.'+b.padEnd(6,'0').slice(0,6)+'Z'},whole=t=>new Date(t).toISOString().replace(/\.\d+Z$/,'Z');
const isObj=e=>e!==null&&typeof e==='object'&&!Array.isArray(e),str=(e,k)=>isObj(e)&&typeof e[k]==='string'?e[k]:'',int=(e,k)=>isObj(e)&&Number.isInteger(e[k])&&Math.abs(e[k])<2**31?e[k]:null,num=(e,k)=>int(e,k)??0,
 arr=(e,k)=>isObj(e)&&Array.isArray(e[k])?e[k]:[],hrs=(e,k)=>[...new Set(arr(e,k).filter(Number.isInteger).slice(0,200))],txts=(e,k)=>arr(e,k).filter(x=>typeof x==='string').slice(0,5),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),
 clean=n=>{n=n.replace(/[\p{C}\s]+/gu,' ').trim();return n?n.slice(0,40):'Sin nombre'},plainT=t=>t.toLowerCase().replace(/[áàâä]/g,'a').replace(/[éèêë]/g,'e').replace(/[íìîï]/g,'i').replace(/[óòôö]/g,'o').replace(/[úùûü]/g,'u');
const order=e=>(e.at||'9')+e.id;      // lo que aún no ha salido es lo más nuevo
const scored=k=>k.startsWith('resultado/')||k.startsWith('parcial/'),when=e=>{const t=Date.parse(str(e.v,'cuando'));return t?whole(t):e.at};

function racesOf(cal){const l=[];for(const c of arr(cal,'carreras')){const slots=arr(c,'salidas').map(s=>Date.parse(str(s,'utc'))).sort((a,b)=>a-b),minutes=Math.round(c.horas*60),classes=txts(c,'clases');
 if(!slots.length||slots.some(isNaN)||!classes.length||!(minutes>=30&&minutes<=2880))continue;
 l.push({id:str(c,'id'),name:str(c,'carrera'),minutes,classes,minDrivers:clamp(int(c,'pilotosMinimo')??1,1,16),slots,special:str(c,'tipo')==='Evento especial',tracks:txts(c,'pista').length?txts(c,'pista'):[str(c,'circuito')]})}
 return l}
const fixOf=(e,r,same)=>{const slot=Date.parse(str(e,'salida')),c=str(e,'clase'),d=int(e,'retraso'),st=arr(e,'relevos').map(x=>({driver:same[str(x,'p')]||str(x,'p'),minutes:num(x,'min')})).filter(x=>x.minutes>0&&x.minutes<=2880).slice(0,100);
 return {class:r.classes.includes(c)?c:null,slot:r.slots.includes(slot)?slot:null,delay:d!==null&&d>=0&&d<=300?d:null,stints:st.length?st:null}};
const score=(mine,kind,t)=>{const x=mine.find(([k])=>k.startsWith(kind)&&k.endsWith('/'+t)),v=x?.[1].v,place=int(v,'puesto');if(!v||!(place>0&&place<1000))return null;const n=k=>clamp(num(v,k),0,1e5);
 return {final:kind==='resultado/',place,of:n('de'),overall:n('general'),total:n('total'),class:clean(str(v,'clase')),car:str(v,'coche')?clean(str(v,'coche')):'',laps:n('vueltas'),incidents:n('incidentes'),session:v.sesion>0?v.sesion:0,byHand:int(v,'mano')===1,started:int(v,'empieza')===1,at:when(x[1])}};
const scores=mine=>Object.fromEntries(TEAMS.map(t=>[t,score(mine,'resultado/',t)||score(mine,'parcial/',t)]).filter(x=>x[1]));

class Equipo{
 constructor(code,me,{api,project,version,brand}){Object.assign(this,{code:tidy(code),me,version,brand,error:'',at:0,rev:0,busy:false,back:[],plans:{rev:-1}});this.docs=`projects/${project}/databases/(default)/documents`;this.url=`${api}/v1/${this.docs}`;
  this.store='equipo/'+this.code;let s;try{s=JSON.parse(localStorage.getItem(this.store))}catch{}this.s=s?.lista===LISTA?s:{lista:LISTA,hasta:'',datos:{},espera:[]}}
 save(){try{localStorage.setItem(this.store,JSON.stringify(this.s))}catch{}}
 async open(){const k=await crypto.subtle.importKey('raw',bytes(this.code),'PBKDF2',false,['deriveBits']),all=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes('SpotterIA/resistencia/1'),iterations:100000},k,384));
  this.key=await crypto.subtle.importKey('raw',all.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);this.room=hex(all.slice(32));return this}
 // nonce(12) + sello(16) + texto, como la app. El navegador pone el sello detrás.
 async seal(text,id){const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(id)},this.key,bytes(text))),n=c.length-16;return b64([...iv,...c.slice(n),...c.slice(0,n)])}
 async unseal(text,id){const b=un64(text);return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:bytes(id)},this.key,new Uint8Array([...b.slice(28),...b.slice(12,28)])))}
 write(l,undo=false){
  if(!l.length||l.length>100||l.some(c=>!GOOD.test(c.clave)||c.valor!=null&&(!isObj(c.valor)||JSON.stringify(c.valor).length>(c.clave.startsWith('sala/')?2*MAX:MAX))))throw Error('Ese cambio no es válido');
  if(!undo)this.back.push(l.map(c=>({clave:c.clave,valor:this.s.datos[c.clave]?.v??null})));
  for(const c of l){const id=newId(12),v=c.valor==null?null:structuredClone(c.valor);this.s.espera.push({id,c:c.clave,v,q:this.me});this.s.datos[c.clave]={v,at:'',id}}
  this.rev++;this.at=0;this.save()}
 undo(){const b=this.back.pop();if(!b)throw Error('No hay nada que deshacer');this.write(b,true)}
 async post(url,o){const r=await globalThis.fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o),signal:AbortSignal.timeout(15000)});return [r.status,r.ok?await r.json():null]}
 /** Manda lo que espera y trae lo que han cambiado los demás. Como mucho, una vez cada tantos milisegundos. */
 async sync(every){
  if(this.busy||Date.now()-this.at<every)return;this.busy=true;this.at=Date.now();const s=this.s;
  const bad=n=>{this.error=n===403?'El servidor no deja entrar ahora. Lo que cambies se queda en este móvil hasta entonces':'El equipo no contesta ahora. Lo intento otra vez en un momento'};
  try{
   while(s.espera.length){
    const now=s.espera.slice(0,20),writes=await Promise.all(now.map(async x=>({update:{name:`${this.docs}/resistencia/${this.room}/cambios/${x.id}`,fields:{version:{stringValue:this.version},datos:{stringValue:await this.seal(JSON.stringify({Clave:x.c,Valor:x.v,Quien:x.q}),x.id)}}},updateTransforms:[{fieldPath:'creado',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}})));
    const [n]=await this.post(this.url+':commit',{writes});
    // Ya estaba: llegó la otra vez aunque no lo supiéramos. De uno en uno para no perder los que no.
    if(n===409&&now.length>1){for(const w of writes){const [m]=await this.post(this.url+':commit',{writes:[w]});if(m!==200&&m!==409)return bad(m)}}else if(n!==200&&n!==409)return bad(n);
    s.espera=s.espera.filter(x=>!now.includes(x));this.save();this.rev++}
   for(;;){
    const from=s.hasta,since=from?whole(Date.parse(from)-10000):'2026-01-01T00:00:00Z';
    const [n,rows]=await this.post(`${this.url}/resistencia/${this.room}:runQuery`,{structuredQuery:{from:[{collectionId:'cambios'}],where:{fieldFilter:{field:{fieldPath:'creado'},op:'GREATER_THAN',value:{timestampValue:since}}},orderBy:[{field:{fieldPath:'creado'},direction:'ASCENDING'}],limit:PAGE}});
    if(n!==200)return bad(n);let got=0,news=false;
    for(const {document:d} of rows){if(!d)continue;got++;const id=d.name.split('/').pop(),at=stamp(d.fields.creado.timestampValue);if(at>s.hasta){s.hasta=at;news=true}
     const known=Object.values(s.datos).some(x=>x.id===id&&x.at===at);if(known)continue;
     let c;try{c=JSON.parse(await this.unseal(d.fields.datos.stringValue,id))}catch{continue}      // no lo ha escrito nadie del equipo
     if(!c?.Clave||!GOOD.test(c.Clave)||c.Valor!=null&&!isObj(c.Valor))continue;
     const had=s.datos[c.Clave];      // lo mío que aún no ha salido es más nuevo que lo que llegue
     if(had&&(had.at===''?had.id!==id&&s.espera.some(x=>x.id===had.id):at+id<=had.at+had.id))continue;
     s.datos[c.Clave]={v:c.Valor??null,at,id};news=true}
    if(news){this.rev++;this.save()}
    if(got<PAGE||s.hasta===from)break}
   this.error=''}
  catch(e){console.warn(e);this.error='Sin conexión con el equipo. Lo que cambies se envía al volver internet'}
  finally{this.busy=false}}
 // Cada persona una vez, aunque use dos ordenadores: igual que People en Crew.cs.
 pilots(){const g=new Map(),long=l=>l.reduce((a,x)=>plainT(x.name).length>plainT(a.name).length?x:a);
  for(const [k,e] of Object.entries(this.s.datos))if(k.startsWith('piloto/')&&e.v){const id=k.slice(7),name=clean(str(e.v,'nombre')),key=name==='Sin nombre'?id+'?':plainT(name);g.has(key)||g.set(key,[]);g.get(key).push({id,e,name})}
  for(const k of [...g.keys()].filter(k=>!k.includes(' '))){const full=[...g.keys()].filter(x=>x.startsWith(k+' '));if(full.length===1){g.get(full[0]).push(...g.get(k));g.delete(k)}}
  return [...g.values()].map(l=>{const ids=l.map(x=>x.id).sort(),last=[...l].sort((a,b)=>ord(order(b.e),order(a.e)));return {id:ids[0],ids,name:long(last).name,rating:last.map(x=>clamp(num(x.e.v,'irating'),0,15000)).find(x=>x>0)||0}}).sort((a,b)=>ord(a.name.toUpperCase(),b.name.toUpperCase())||ord(a.id,b.id))}
 view(cal){
  const all=Object.entries(this.s.datos),pilots=this.pilots(),P=Object.fromEntries(pilots.map(p=>[p.id,p])),same=Object.fromEntries(pilots.flatMap(p=>p.ids.map(i=>[i,p.id])));
  if(this.plans.rev!==this.rev||this.plans.cal!==cal){const races={};
   for(const r of racesOf(cal)){const mine=all.filter(([k])=>{const p=k.split('/');return p.length===3&&p[1]===r.id});if(!mine.length)continue;const last=k=>k.split('/')[2],newest=kind=>{const m={};for(const [k,e] of mine)if(k.startsWith(kind)){const id=same[last(k)]||last(k);if(!m[id]||order(e)>order(m[id]))m[id]=e}return Object.entries(m)};
    const votes=newest('voto/').filter(([id,e])=>e.v&&P[id]).map(([id,e])=>({id,v:e.v})).sort((a,b)=>ord(P[a.id].name.toUpperCase(),P[b.id].name.toUpperCase())||ord(a.id,b.id));
    const going=votes.filter(x=>str(x.v,'va')==='si').map(x=>{const c=txts(x.v,'clases').filter(y=>r.classes.includes(y));return {...P[x.id],classes:c.length?c:r.classes,no:new Set(hrs(x.v,'no')),yes:new Set(hrs(x.v,'pref'))}});
    const seats=Object.fromEntries(newest('sitio/').map(([id,e])=>[id,str(e.v,'equipo')])),fixes=Object.fromEntries(mine.filter(([k])=>k.startsWith('equipo/')).map(([k,e])=>[last(k),fixOf(e.v,r,same)]));
    // Lo último que se tocó, no la hora de ahora: así no cambia solo cuando pasa una salida.
    const since=mine.filter(([k])=>!scored(k)).map(([,e])=>e.at||stamp(whole(Date.now()))).sort().at(-1)||'2026-01-01T00:00:00Z';
    races[r.id]={votes:votes.map(x=>({id:x.id,va:str(x.v,'va'),clases:txts(x.v,'clases'),no:hrs(x.v,'no'),pref:hrs(x.v,'pref')})),seats,minutes:r.minutes,fixes:Object.fromEntries(Object.entries(fixes).map(([t,x])=>[t,{clase:x.class!==null,salida:x.slot!==null,retraso:x.delay!==null,relevos:x.stints!==null}])),plan:reparte(r,going,seats,fixes,Date.parse(since)),results:scores(mine)}}
   const by=l=>{const m=new Map();for(const x of l){const id=x[0].split('/')[1];m.has(id)||m.set(id,[]);m.get(id).push(x)}return m};
   const others=[...by(all.filter(([k,e])=>scored(k)&&e.v&&k.split('/')[1].startsWith('libre-')))].map(([id,l])=>{const v=l[0][1].v,track=clean(str(v,'pista')),name=clean(str(v,'nombre'));return {id,name:name==='Sin nombre'?track:name,track,minutes:clamp(num(v,'min'),0,2880),at:l.map(x=>when(x[1])).sort().at(-1),results:scores(l)}}).filter(x=>Object.keys(x.results).length).sort((a,b)=>ord(b.at,a.at));
   const rooms=Object.fromEntries([...by(all.filter(([k,e])=>k.startsWith('sala/')&&e.v))].map(([id,l])=>[id,l.map(([k,{v}])=>({session:+k.split('/')[2],sof:num(v,'sof'),exact:int(v,'exacto')===1,split:num(v,'split'),splits:num(v,'splits'),cars:num(v,'coches'),sofs:isObj(v.sofs)?Object.fromEntries(Object.entries(v.sofs).filter(x=>typeof x[1]==='number').slice(0,10)):{}})).sort((a,b)=>a.session-b.session)]));
   this.plans={rev:this.rev,cal,races,others,rooms}}
  const {races,others,rooms}=this.plans;return {me:same[this.me]||this.me,undo:this.back.length>0,ready:true,error:this.error,waiting:this.s.espera.length,rating:0,pilots,races,others,rooms}}
 async cars(race,session){const t=str(this.s.datos[`sala/${race}/${session}`]?.v,'filas');if(!t)return [];const b=un64(t);
  const j=b[0]===0x1f&&b[1]===0x8b?await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text():new TextDecoder().decode((await import('./brotli.js')).default(b));
  return JSON.parse(j).map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k[0].toLowerCase()+k.slice(1),v])))}
 /** Como Finish.FromFile y Crew.Import. */
 async file(f,cal){
  const T=t=>(t??'').replace(/\p{Cc}/gu,'').trim().slice(0,60),track=plainT(T(f.track)),start=Date.parse(f.start),off=r=>Math.min(...r.slots.map(x=>Math.abs(x-start)/MIN)),libre='libre-'+f.session;
  if(!(f.session>0&&f.session<=999999999999)||!f.rows?.length||f.rows.length>100||f.rows.some(r=>!(r.place>0&&r.classPlace>0))||isNaN(start))throw Error('Ese archivo no es un resultado de carrera de iRacing');
  const race=racesOf(cal).filter(r=>off(r)<=90&&r.tracks.some(t=>track.includes(plainT(t)))).sort((a,b)=>off(a)-off(b)||a.minutes-b.minutes)[0]||{id:libre,name:T(f.series)||T(f.track),minutes:0,classes:[]};
  const cls=c=>race.classes.length===1?race.classes[0]:race.classes.find(x=>plainT(c).includes(plainT(x)))||c,rows=[...f.rows].sort((a,b)=>a.place-b.place).map(r=>({...r,class:cls(T(r.class)),number:T(r.number),name:T(r.name),car:T(r.car),drivers:r.drivers.slice(0,16).map(T)})),sofs={};
  for(const [k,v] of Object.entries(f.sofs||{}).slice(0,10)){const c=cls(T(k));sofs[c]=Math.max(sofs[c]||0,v)}
  const teamOf=n=>{n=plainT(n);return n.includes(plainT(this.brand).split(' ')[0])?/\b(blue|azul)\b/.test(n)?'Blue':/\b(red|rojo)\b/.test(n)?'Red':/\b(yellow|amarillo)\b/.test(n)?'Yellow':'':''},ours=[];
  for(const r of rows){const t=teamOf(r.name);if(t&&!ours.some(x=>x.t===t))ours.push({t,r})}
  let id=race.id;if(ours.some(({t})=>{const s=this.s.datos[`resultado/${id}/${t}`]?.v?.sesion;return s>0&&s!==f.session}))id=libre;
  const big=rows.map(r=>({Place:r.place,ClassPlace:r.classPlace,Class:r.class,Number:r.number,Name:r.name,Car:r.car,Laps:r.laps,Incidents:r.incidents,Best:r.best,Gap:r.gap,Rating:r.rating,Drivers:r.drivers}));
  const zip=b64(new Uint8Array(await new Response(new Blob([JSON.stringify(big)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()));
  this.write([...ours.map(({t,r})=>({clave:`resultado/${id}/${t}`,valor:{puesto:r.classPlace,de:rows.filter(x=>x.class===r.class).length,general:r.place,total:rows.length,clase:r.class,coche:r.car,vueltas:r.laps,incidentes:r.incidents,sesion:f.session,nombre:race.name,pista:T(f.track),min:race.minutes,empieza:0}})),
   {clave:`sala/${id}/${f.session}`,valor:{sof:f.sof,exacto:1,sofs,split:f.split,splits:f.splits,coches:rows.length,filas:zip}}]);
  if(!ours.length)throw Error(`He guardado la sala, pero ningún coche se llama ${this.brand} Blue, Red o Yellow. Pon el puesto a mano`)}
}

// La página del móvil. La pestaña «Resistencia» es la misma del panel de la app: hacer.py la copia tal cual, y aquí se le contesta lo que allí contesta la app.
const $=q=>document.querySelector(q),el=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p))a in e&&a!=='list'?e[a]=v:e.setAttribute(a,v);e.append(...k);return e},f=(v,d=0)=>v==null?'–':v.toFixed(d).replace('.',','),put=(e,k,v)=>{if(e[k]!==v)e[k]=v},S=null;
let toastEnd;function flash(t){clearTimeout(toastEnd);$('#toast').textContent=t;toastEnd=setTimeout(()=>$('#toast').textContent='',5000)}
let E=null,CAL=null;
try{CAL=JSON.parse(localStorage.getItem('calendario'))}catch{}
const local={
 '/api/resistencia':b=>{if(b)b.deshacer?E.undo():E.write(b.cambios);const r=E.rev;E.sync(15000).then(()=>{if(E.rev!==r||E.error)RS.load()});return E.view(CAL)},
 '/api/calendario':async()=>{try{const r=await globalThis.fetch(CONF.calendario);if(!r.ok)throw 0;const c=await r.json();CAL=c;try{localStorage.setItem('calendario',JSON.stringify(c))}catch{}}catch{if(!CAL)throw Error('No se ha podido cargar el calendario. Mira si tienes internet')}setTimeout(()=>RS.load());return CAL},
 '/api/sala':b=>E.cars(b.carrera,b.sesion),
 '/api/sala-archivo':async b=>{await E.file(b,CAL);E.sync(0);return E.view(CAL)}
};
const answer=async(u,b)=>{const j=structuredClone(await local[u](b));return {ok:true,json:async()=>j}},post=(u,b={})=>answer(u,b);
// La pestaña pide las cosas con fetch, como en la app; aquí las contesta esta misma página.
const fetch=u=>answer(u);
// --- resistencia: quién corre, los equipos y el planning. Los cálculos los hace Lineup.cs; aquí solo se enseña y se corrige.
const caDay=(t,o={weekday:'short',day:'numeric',month:'short'})=>new Date(t).toLocaleString('es-ES',{...o,hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}),caTime=t=>caDay(t,{}),
 caLong=h=>{const m=Math.round(h*60);return [m>=60?Math.floor(m/60)+' h':'',m%60?m%60+' min':''].filter(Boolean).join(' ')};
const RS={cal:null,d:null,txt:'',v:'',all:false,at:0,race:'',who:'',late:false,head:el('p',{className:'empty'}),now:el('p',{className:'empty',role:'status'}),undo:el('button',{className:'btn',textContent:'Deshacer',hidden:true,onclick:()=>RS.send([],true)}),body:el('div')};
$('#t-resistencia').append(el('h2',{textContent:'Carreras de resistencia'}),RS.head,el('div',{className:'row rsn'},RS.now,RS.undo),RS.body);
{const TEAMS=['Blue','Red','Yellow'],TINT={Blue:'#4aa3ff',Red:'#ff6a5f',Yellow:'#ffd23f'},INK=['#6fb1e0','#ffb92e','#3fd98a','#e08be0','#ff8d6b','#b7c4d6','#a5a0ff','#d6d95a'],WAY={si:'Va',duda:'Duda',no:'No va'};
 const full=t=>'Electric Motorsport '+t,ms=c=>c.horas*36e5,hourOf=(h,o)=>new Date(h*36e5).toLocaleString('es-ES',{timeZone:'Europe/Madrid',...o}),clock=h=>+hourOf(h,{hour:'2-digit',hourCycle:'h23'}),night=h=>{const c=clock(h);return c>=23||c<7};
 const info=id=>RS.d?.races[id]||{...none,results:RS.d?.others.find(x=>x.id===id)?.results||{}},none={votes:[],seats:{},fixes:{},plan:{teams:[],out:[],problem:''}},pilot=id=>RS.d?.pilots.find(p=>p.id===id),nice=n=>n.replace(/(^|\s)\p{Ll}/gu,x=>x.toUpperCase()),name=id=>nice(pilot(id)?.name||'')||'Ya no está',vote=(r,id)=>info(r).votes.find(v=>v.id===id);
 const btn=(id,text,on,go,more={})=>el('button',{id,className:'btn'+(on?' on':''),textContent:text,'aria-pressed':!!on,onclick:go,...more}),act=(id,text,go,more={})=>el('button',{id,className:'btn',textContent:text,onclick:go,...more});
 const pick=(id,label,opts,val,go)=>el('select',{id,'aria-label':label,onchange(){go(this.value)}},...opts.map(([v,t])=>el('option',{value:v,textContent:t,selected:v===val})));
 const got=j=>{const t=JSON.stringify(j);RS.d=j;const me=pilot(j.me);if(me&&j.rating&&me.rating!==j.rating&&RS.told!==j.rating){RS.told=j.rating;setMe({irating:j.rating})}if(t!==RS.txt){RS.txt=t;RS.paint()}};
 RS.load=()=>fetch('/api/resistencia').then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error);got(j)}).catch(()=>{});
 RS.send=(cambios,deshacer=false)=>post('/api/resistencia',{cambios,deshacer}).then(r=>r.json()).then(j=>{document.activeElement?.blur?.();got(j);setTimeout(RS.load,2500)}).catch(e=>{flash(e.message);RS.txt='';RS.load()});
 RS.show=()=>{RS.paint();RS.load();if(Date.now()-RS.at<6e5)return;RS.at=Date.now();if(!RS.cal)RS.head.textContent='Cargando…';
  fetch('/api/calendario').then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error);RS.cal=j;RS.paint()}).catch(e=>{RS.at=0;if(!RS.cal)RS.head.textContent=e.message||'No se ha podido cargar'})};
 setInterval(()=>{if(!$('#t-resistencia').hidden&&!document.hidden)RS.load()},2e4);
 // Quien vota por primera vez se apunta con el nombre que ya tiene puesto en la app.
 const mine=()=>{const id=RS.d.me,p=pilot(id),n=p?.name||S?.config.driverName?.trim();if(!n){flash('Pon primero tu nombre, arriba del calendario');$('#rs-name')?.focus();return null}
  return p&&(!RS.d.rating||p.rating===RS.d.rating)?[]:[{clave:'piloto/'+id,valor:{nombre:n,irating:RS.d.rating||p?.rating||0}}]};
 const setVote=(c,id,ch)=>{const v=vote(c.id,id)||{va:'',clases:c.clases,no:[],pref:[]},n={va:v.va,clases:v.clases,no:v.no,pref:v.pref,...ch},me=id===RS.d.me?mine():[];if(me)RS.send([...me,{clave:`voto/${c.id}/${id}`,valor:n.va?n:null}])};
 // Quien usa dos ordenadores tiene dos números: lo suyo se cambia en todos a la vez.
 const setPilot=(p,v)=>RS.send((p?.ids||[RS.d.me]).map(id=>({clave:'piloto/'+id,valor:v}))),setMe=ch=>{const p=pilot(RS.d.me);setPilot(p,{nombre:p?.name||S?.config.driverName||'',irating:RS.d.rating||p?.rating||0,...ch})};
 // La ficha del equipo: cada piloto una vez, de más a menos iRating.
 const HUES=['#1fcbf2','#ffb92e','#3fd98a','#e08be0','#ff8d6b','#a5a0ff','#d6d95a','#6fb1e0'],hue=id=>HUES[parseInt(id.slice(0,4),16)%HUES.length],initials=n=>n.split(' ').filter(Boolean).slice(0,2).map(x=>[...x][0].toUpperCase()).join(''),thousands=n=>String(n).replace(/\B(?=(\d{3})+$)/g,'.');
 const roster=()=>{const l=[...RS.d.pilots].sort((a,b)=>b.rating-a.rating),r=l.filter(p=>p.rating),avg=r.length?Math.round(r.reduce((a,p)=>a+p.rating,0)/r.length):0;if(!l.length)return [];
  return [el('div',{className:'crw'},el('div',{className:'crh'},el('h3',{textContent:'Electric Motorsport'}),el('small',{textContent:[l.length===1?'1 piloto':l.length+' pilotos',avg&&'media de '+thousands(avg)].filter(Boolean).join(' · ')})),
   el('div',{className:'crl'},...l.map(p=>{const me=p.id===RS.d.me;return el('button',{id:'rs-w'+p.id,className:'crc'+(me?' me':''),style:`--hue:${hue(p.id)}`,'aria-expanded':RS.edit===p.id,title:'Cambiar el nombre o el iRating',onclick(){RS.edit=RS.edit===p.id?'':p.id;RS.paint()}},el('i',{textContent:initials(p.name),'aria-hidden':'true'}),el('span',{},el('b',{textContent:nice(p.name)}),...(me?[el('small',{textContent:'Tú'})]:[])),el('strong',{},p.rating?thousands(p.rating):'–',el('small',{textContent:'iRating'})))})),
   ...l.filter(p=>p.id===RS.edit).map(editor))]};
 const editor=p=>{const me=p.id===RS.d.me,auto=me&&RS.d.rating,n=el('input',{type:'text',id:'rs-en',maxLength:40,value:p.name,'aria-label':'Nombre'}),i=el('input',{type:'number',id:'rs-ei',min:0,max:15000,value:auto||p.rating||'',disabled:!!auto,title:auto?'Lo da iRacing':'','aria-label':'iRating'});
  return el('form',{className:'row cre',onsubmit(e){e.preventDefault();const name=n.value.trim();if(!name)return flash('Pon un nombre');RS.edit='';document.activeElement?.blur?.();setPilot(p,{nombre:name,irating:Math.min(15000,Math.max(0,Math.round(+i.value||0)))})}},n,el('label',{},'iRating ',i),el('button',{className:'btn on',textContent:'Guardar'}),
   RS.drop===p.id?act('rs-ed','¿Seguro? Se quita de todas las carreras',()=>{RS.edit=RS.drop='';setPilot(p,null)},{type:'button'}):act('rs-ed','Quitar del equipo',()=>{RS.drop=p.id;RS.paint()},{type:'button'}),el('small',{textContent:'Dos con el mismo nombre se juntan en uno. Si sois dos que os llamáis igual, poned el apellido.'}))};
 const classes=(c,id,k)=>{const v=vote(c.id,id),l=v?.clases.length?v.clases:c.clases;return c.clases.map(x=>btn(`rs-${k}-${x}`,x,l.includes(x),()=>{const n=l.includes(x)?l.filter(y=>y!==x):[...l,x];n.length?setVote(c,id,{clases:n}):flash('Deja al menos una clase')}))};
 // Lo que hay puesto a mano en un equipo, más lo que se cambie. Al tocar los relevos se fija todo: van atados a esa salida y a esos pilotos.
 const fixed=(c,t,ch={})=>{const x=info(c.id).fixes[t]||{},n={...(x.clase&&{clase:t0(c,t).class}),...(x.salida&&{salida:t0(c,t).slot}),...(x.retraso&&{retraso:t0(c,t).delay}),...(x.relevos&&{relevos:list(t0(c,t).stints)}),...ch};for(const k in n)if(n[k]==null)delete n[k];return {clave:`equipo/${c.id}/${t}`,valor:Object.keys(n).length?n:null}},
  t0=(c,t)=>info(c.id).plan.teams.find(x=>x.team===t),list=l=>l.map(s=>({p:s.driver,min:s.minutes})),
  pin=(c,p,stints)=>RS.send([fixed(c,p.team,{clase:p.class,salida:p.slot,retraso:p.delay,relevos:list(stints)}),...p.drivers.map(d=>({clave:`sitio/${c.id}/${d}`,valor:{equipo:p.team}}))]);

 // Las de equipos que no están en el calendario, con la misma forma que las demás.
 const loose=()=>(RS.d?.others||[]).map(o=>({id:o.id,carrera:o.name===o.track?'Carrera de equipos: '+o.track:o.name,circuito:o.track,horas:o.minutes/60,clases:[],salidas:[{utc:o.at||new Date().toISOString()}],left:[],other:true,horasConfirmadas:true})),
  live=(c,r)=>r.started&&!r.final&&(!r.at||Date.now()<Date.parse(r.at)+Math.max(ms(c),36e5)+36e5);
 const LOGOS={'daytona-24':'daytona-24','bathurst-12':'bathurst-12','sebring-12':'sebring-12','texas-8-hour':'texas-8-hour','rburgring-24':'nurburgring-24','watkins-glen-6-hour':'watkins-glen-6','-spa-24':'spa-24','6-hours-of-road-america':'road-america-6','suzuka-1000':'suzuka-1000','silverstone-24':'silverstone-24','petit-le-mans':'petit-le-mans'},
  KINDS={'GT Endurance':'gt-endurance','Global Endurance':'global-endurance','IMSA Endurance':'imsa-endurance'},
  logo=(c,big)=>{const n=KINDS[c.tipo]||Object.entries(LOGOS).find(([k])=>c.id.includes(k))?.[1];return el('span',{className:'rsg'+(big?' big':'')},...(n?[el('img',{src:`logo/${n}.webp`,alt:'',loading:'lazy',decoding:'async'})]:[]))},
  rooms=c=>RS.d?.rooms?.[c.id]||[],roomOf=(c,r)=>r.session?rooms(c).find(x=>x.session===r.session):null,sof=x=>x.sof?`SOF ${x.sof}${x.exact?'':' aprox.'}`:'',split=x=>x.split?`split ${x.split}${x.splits?' de '+x.splits:''}`:'';
 const over=c=>c.other||Date.parse(c.salidas.at(-1).utc)+ms(c)+36e5<Date.now(),begun=c=>Date.parse(c.salidas[0].utc)<Date.now(),short=r=>`P${r.place}${r.of?' de '+r.of:''}${r.class?' en '+r.class:''}`,done=c=>TEAMS.map(t=>[t,info(c.id).results[t]]).filter(x=>x[1]);
 function card(c){const i=info(c.id),me=vote(c.id,RS.d?.me),go=i.votes.filter(v=>v.va==='si'),now=Date.now(),next=c.left.find(s=>Date.parse(s.utc)>now),k='c'+c.id;
  return el('div',{className:'set rsc'},logo(c),el('span',{},c.carrera,el('small',{textContent:c.other?`${c.horas?caLong(c.horas)+'. ':''}Fuera del calendario de resistencia.`:`${caLong(c.horas)}. ${c.clases.join(', ')}. Licencia ${c.licencia}.${c.pilotosMinimo>1?` Mínimo ${c.pilotosMinimo} pilotos.`:''}`}),
    ...(done(c).length?[el('div',{className:'rsr'},...done(c).map(([t,r])=>el('span',{style:`--team:${TINT[t]}`},el('b',{textContent:t}),' '+(live(c,r)?'corriendo ahora':[short(r)+(r.final?'':', sin acabar'),...(roomOf(c,r)?[split(roomOf(c,r)),sof(roomOf(c,r))]:[])].filter(Boolean).join(' · ')))))]:[]),...(c.other?[]:[el('small',{textContent:(c.left.length>1?'Salidas: ':over(c)?'Corrida: ':'Última salida: ')+(c.left.length?c.left:c.salidas).map(s=>s.texto).join(' · ')})]),
    ...(c.horasConfirmadas||over(c)?[]:[el('small',{className:'guess',textContent:'Previsión: la fecha es oficial, y las horas son las de la edición anterior.'})])),el('b',{textContent:next?caDay(next.utc):over(c)?new Date(c.salidas.at(-1).utc).toLocaleDateString('es-ES',{day:'numeric',month:'short',timeZone:'Europe/Madrid'}):'En curso'}),
   ...(RS.d?.ready?[over(c)?el('div',{className:'row'},act(`rs-${k}-see`,done(c).length?'Ver resultado':'Poner el resultado',()=>RS.open(c.id))):el('div',{className:'row'},...[['si','Voy'],['duda','Duda'],['no','No voy']].map(([v,t])=>btn(`rs-${k}-${v}`,t,me?.va===v,()=>setVote(c,RS.d.me,{va:me?.va===v?'':v}))),...(me&&me.va!=='no'?[el('i'),...classes(c,RS.d.me,k)]:[]),el('i'),act(`rs-${k}-see`,'Ver planning',()=>RS.open(c.id)),
     el('small',{textContent:go.length?`Van ${go.length}: ${go.map(v=>name(v.id)).join(', ')}`:'Todavía no va nadie'}))]:[]))}

 function hours(c,id){const v=vote(c.id,id),no=new Set(v.no),pref=new Set(v.pref),a=Math.floor(Date.parse(c.salidas[0].utc)/36e5),b=Math.ceil((Date.parse(c.salidas.at(-1).utc)+ms(c))/36e5)+1,days=new Map();
  for(let h=a;h<b;h++){const d=hourOf(h,{weekday:'short',day:'numeric'});days.has(d)||days.set(d,[]);days.get(d).push(h)}
  const save=()=>setVote(c,id,{no:[...no],pref:[...pref]}),fill=(set,off)=>{for(let h=a;h<b;h++)if(night(h)){set.add(h);off.delete(h)}save()};
  return el('div',{className:'plan'},el('b',{textContent:'Horas de '+name(id)}),el('small',{textContent:'Pulsa una hora para cambiarla: puede, prefiere, no puede. Son horas de España.'}),
   ...[...days].map(([d,l])=>el('div',{className:'rsh'},el('span',{textContent:d}),...l.map((h,n)=>{const s=no.has(h)?'no':pref.has(h)?'pref':'';return el('button',{id:'rs-h'+h,className:s+(night(h)?' dark':''),textContent:clock(h),style:n?'':`grid-column:${clock(h)+2}`,title:`${d}, ${clock(h)}:00. ${s==='no'?'No puede':s?'Prefiere':'Puede'}`,'aria-label':`${d}, ${clock(h)}:00. ${s==='no'?'No puede':s?'Prefiere':'Puede'}`,
     onclick(){if(s==='no')no.delete(h);else if(s){pref.delete(h);no.add(h)}else pref.add(h);save()}})}))),
   el('div',{className:'row'},act('rs-hn','Prefiere la noche',()=>fill(pref,no)),act('rs-hx','No puede de noche',()=>fill(no,pref)),act('rs-hc','Puede siempre',()=>{no.clear();pref.clear();save()}),act('rs-hz','Cerrar',()=>{RS.who='';RS.paint()})))}

 function people(c){const i=info(c.id),row=p=>{const v=vote(c.id,p.id),where=i.plan.teams.find(t=>t.drivers.includes(p.id))?.team,k='p'+p.id;
   return el('div',{className:'set rsp'},el('span',{},nice(p.name)+(p.id===RS.d.me?' (tú)':''),el('small',{textContent:[p.rating?p.rating+' de iRating':'Sin iRating puesto',v?.pref.length&&'prefiere '+v.pref.length+' h',v?.no.length&&'no puede '+v.no.length+' h'].filter(Boolean).join(', ')})),
    el('div',{className:'row'},pick(`rs-${k}-v`,'¿Va '+p.name+'?',[['','Sin contestar'],...Object.entries(WAY)],v?.va||'',x=>setVote(c,p.id,{va:x})),
     ...(v&&v.va!=='no'?[...classes(c,p.id,k),act(`rs-${k}-h`,'Horas',()=>{RS.who=RS.who===p.id?'':p.id;RS.paint()},{'aria-expanded':RS.who===p.id})]:[]),
     ...(v?.va==='si'?[pick(`rs-${k}-t`,'Equipo de '+p.name,[['','Automático'+(where&&!i.seats[p.id]?': '+where:'')],...TEAMS.map(t=>[t,t])],i.seats[p.id]||'',x=>RS.send([{clave:`sitio/${c.id}/${p.id}`,valor:x?{equipo:x}:null}]))]:[])))};
  const nm=el('input',{type:'text',id:'rs-new',placeholder:'Nombre',maxLength:40,'aria-label':'Nombre del piloto'}),ir=el('input',{type:'number',id:'rs-newir',placeholder:'iRating',min:0,max:15000,'aria-label':'iRating del piloto'});
  const l=[...RS.d.pilots].sort((a,b)=>rank(a)-rank(b)||b.rating-a.rating);function rank(p){return ['si','duda','','no'].indexOf(vote(c.id,p.id)?.va||'')}
  return el('div',{},...l.flatMap(p=>[row(p),...(RS.who===p.id&&vote(c.id,p.id)?[hours(c,p.id)]:[])]),
   el('form',{className:'row',onsubmit(e){e.preventDefault();const n=nm.value.trim();if(!n)return;const id=[...crypto.getRandomValues(new Uint8Array(4))].map(x=>x.toString(16).padStart(2,'0')).join('');RS.send([{clave:'piloto/'+id,valor:{nombre:n,irating:+ir.value||0}},{clave:`voto/${c.id}/${id}`,valor:{va:'si',clases:c.clases,no:[],pref:[]}}])}},nm,ir,el('button',{className:'btn',textContent:'Añadir a alguien sin la app'})))}

 function team(c,p){const i=info(c.id),fx=i.fixes[p.team]||{},k='t'+p.team,start=Date.parse(p.slot)+p.delay*6e4,ink=Object.fromEntries(p.drivers.map((d,n)=>[d,INK[n%INK.length]])),st=p.stints,at=[];let t=start;for(const s of st){at.push(t);t+=s.minutes*6e4}
  const total=st.reduce((a,s)=>a+s.minutes,0),now=Date.now(),sum=d=>st.filter(s=>s.driver===d).reduce((a,s)=>a+s.minutes,0),cp=()=>st.map(s=>({...s})),
   // Los minutos que gana un relevo los pierde el de al lado: la carrera siempre queda cubierta.
   len=(n,m)=>{const l=cp(),o=n+1<l.length?n+1:n-1;m=Math.round(m);if(o<0)return flash('Pártelo primero para darle minutos a otro');const both=l[n].minutes+l[o].minutes;if(!(m>0&&m<both))return flash(`Entre este relevo y el de al lado suman ${both} min`),RS.paint();l[n].minutes=m;l[o].minutes=both-m;pin(c,p,l)},
   text=()=>[`${full(p.team)}. ${c.carrera}, ${p.class}`,`Sesión: ${caDay(p.slot)}. Luz verde: ${caTime(start)} (hora de España)`,...st.map((s,n)=>`${caDay(at[n],{weekday:'short'})} a ${caTime(at[n]+s.minutes*6e4)}  ${name(s.driver)}`)].join('\n');
  const ticks=[];for(let h=Math.ceil(start/36e5);h*36e5<t;h++)if(clock(h)%(total>900?3:1)===0)ticks.push(el('i',{textContent:clock(h),style:`left:${(h*36e5-start)/(t-start)*100}%`}));
  const dark=[];for(let h=Math.floor(start/36e5);h*36e5<t;h++)if(night(h)){const x=Math.max(h*36e5,start),y=Math.min((h+1)*36e5,t);dark.push(el('u',{style:`left:${(x-start)/(t-start)*100}%;width:${(y-x)/(t-start)*100}%`}))}
  return el('div',{className:'plan rst',style:`--team:${TINT[p.team]}`},el('h3',{},full(p.team),el('small',{textContent:`${p.class}. Sesión ${caDay(p.slot)}, luz verde a las ${caTime(start)}`})),
   ...p.warnings.map(w=>el('small',{className:'guess',textContent:w+'.'})),
   el('div',{className:'rsb','aria-hidden':'true'},el('div',{},...st.map((s,n)=>el('span',{textContent:name(s.driver),title:`${name(s.driver)}, ${caTime(at[n])} a ${caTime(at[n]+s.minutes*6e4)}`,style:`flex:${s.minutes} 1 0;background:${ink[s.driver]||'#777'}`}))),el('div',{},...dark,...ticks)),
   el('small',{textContent:p.drivers.map(d=>`${name(d)} ${caLong(sum(d)/60)||'0 min'}`).join(' · ')+(dark.length?'. La franja oscura es la noche':'')}),
   el('details',{open:RS.shut?.[c.id+p.team]!==true,ontoggle(){(RS.shut??={})[c.id+p.team]=!this.open}},el('summary',{textContent:'Relevos'}),...st.map((s,n)=>el('div',{className:'rsl'+(now>=at[n]&&now<at[n]+s.minutes*6e4?' now':'')},el('b',{textContent:`${caTime(at[n])} a ${caTime(at[n]+s.minutes*6e4)}`}),
     pick(`rs-${k}-d${n}`,'Piloto del relevo '+(n+1),[...p.drivers.map(d=>[d,name(d)]),...(p.drivers.includes(s.driver)?[]:[[s.driver,name(s.driver)+' (no va)']])],s.driver,x=>{const l=cp();l[n].driver=x;pin(c,p,l)}),
     el('label',{},el('input',{type:'number',id:`rs-${k}-m${n}`,min:5,step:5,value:s.minutes,'aria-label':'Minutos del relevo '+(n+1),onchange(){len(n,+this.value)}}),' min'),
     act(`rs-${k}-s${n}`,'Partir',()=>{const l=cp(),h=Math.floor(s.minutes/2);if(h<5)return flash('Es demasiado corto para partirlo');const o=p.drivers.find(d=>d!==s.driver&&d!==st[n+1]?.driver)||p.drivers.find(d=>d!==s.driver)||s.driver;l.splice(n,1,{...s,minutes:s.minutes-h},{driver:o,minutes:h});pin(c,p,l)}),
     act(`rs-${k}-x${n}`,'Quitar',()=>{const l=cp();l[n?n-1:1].minutes+=s.minutes;l.splice(n,1);pin(c,p,l)},{disabled:st.length<2})))),
   el('div',{className:'row'},pick(`rs-${k}-c`,'Clase',[['',fx.clase?'Clase automática':'Clase: '+p.class],...c.clases.map(x=>[x,x])],fx.clase?p.class:'',x=>RS.send([fixed(c,p.team,{clase:x||null})])),
    pick(`rs-${k}-o`,'Salida',[['',fx.salida?'Salida automática':'Salida: '+caDay(p.slot)],...c.salidas.map(x=>[String(Date.parse(x.utc)),x.texto])],fx.salida?String(Date.parse(p.slot)):'',x=>RS.send([fixed(c,p.team,{salida:x?new Date(+x).toISOString():null})])),
    el('label',{},'Luz verde ',el('input',{type:'number',id:`rs-${k}-l`,min:0,max:300,step:5,value:p.delay,onchange(){RS.send([fixed(c,p.team,{retraso:this.value===''?null:Math.min(300,Math.max(0,Math.round(+this.value)))})])}}),' min después de abrir')),
   el('div',{className:'row'},act(`rs-${k}-cp`,'Copiar planning',()=>navigator.clipboard.writeText(text()).then(()=>flash('Copiado. Pégalo donde quieras'),()=>flash('No se ha podido copiar'))),
    fx.relevos?act(`rs-${k}-a`,'Volver al automático',()=>RS.send([{clave:`equipo/${c.id}/${p.team}`,valor:null},...p.drivers.filter(d=>i.seats[d]===p.team).map(d=>({clave:`sitio/${c.id}/${d}`,valor:null}))])):act(`rs-${k}-f`,'Dejarlo fijo así',()=>pin(c,p,st),{title:'Ya no cambiará aunque se apunte o se borre alguien'}),
    ...(p.byHand?[el('small',{textContent:'Relevos fijados a mano. No cambian solos.'})]:[])))}

 // Lo que da iRacing al acabar, o lo que se ponga a mano. Una carrera que no haya visto nadie con la app abierta solo puede ponerse a mano.
 function score(c){const rs=info(c.id).results;return el('div',{className:'rsf'},el('h2',{textContent:'Resultado'}),upload(),...lobby(c),...TEAMS.flatMap(t=>{const r=rs[t],k='r'+t,open=RS.score===t;return [el('div',{className:'set'},el('span',{style:`color:${TINT[t]}`},full(t),el('small',{textContent:!r?'Sin resultado. Sale solo si alguien del equipo está en la carrera con la app abierta.':r.started&&!r.final?live(c,r)?'Corriendo ahora. El resultado sale al acabar.':'Corrió, pero nadie con la app abierta vio el final.':[short(r),r.total&&`P${r.overall} de ${r.total} en total`,r.laps&&r.laps+' vueltas',r.incidents&&r.incidents+' incidentes',r.car,r.session&&'Sesión '+r.session].filter(Boolean).join('. ')+'. '+(r.byHand?'Puesto a mano.':r.final?'Lo ha dado iRacing.':'')}),
     ...(r&&!r.final&&!r.started?[el('small',{className:'guess',textContent:`Así iba${r.at?' el '+caDay(r.at):''}, cuando se fue el último con la app. Falta el resultado final.`})]:[])),act(`rs-${k}-e`,open?'Cerrar':r?'Corregir':'Poner a mano',()=>{RS.score=open?'':t;RS.paint()},{'aria-expanded':open})),
    ...(open?[(()=>{const num=(id,label,v,max)=>el('label',{},label+' ',el('input',{type:'number',id:`rs-${k}-${id}`,min:id==='v'?0:1,max,value:v||''})),a=num('p','Puesto en su clase',r?.place,200),b=num('n','de',r?.of,200),v=num('v','Vueltas',r?.laps,2000),kinds=c.clases.length?c.clases:[...new Set([r?.class,'GT3','LMP2','GTP'].filter(Boolean))],cl=pick(`rs-${k}-c`,'Clase',kinds.map(x=>[x,x]),kinds.includes(r?.class)?r.class:t0(c,t)?.class||kinds[0],()=>{}),val=x=>Math.max(0,Math.round(+x.querySelector('input').value||0));
      return el('form',{className:'row',onsubmit(e){e.preventDefault();const p=val(a),n=val(b);if(!p)return flash('Pon el puesto');if(n&&n<p)return flash('El puesto no puede ser mayor que los coches que había');RS.score='';RS.send([{clave:`resultado/${c.id}/${t}`,valor:{puesto:p,de:n,clase:cl.value,vueltas:val(v),mano:1,...(c.other&&{nombre:c.carrera,pista:c.circuito,min:Math.round(c.horas*60),cuando:c.salidas[0].utc})}}])}},a,b,cl,v,el('button',{className:'btn',textContent:'Guardar'}),...(r?[act(`rs-${k}-x`,'Borrar',()=>{RS.score='';RS.send([{clave:`resultado/${c.id}/${t}`,valor:null},{clave:`parcial/${c.id}/${t}`,valor:null}])})]:[]))})()]:[])]}))}
 // La sala entera. Los coches se piden al abrirla y se guardan mientras no cambie.
 RS.open1='';RS.cars={};
 const mmss=t=>t>0?`${Math.floor(t/60)}:${(t%60).toFixed(3).padStart(6,'0').replace('.',',')}`:'–',ours=n=>{const x=n.toLowerCase();return x.includes('Electric Motorsport'.split(' ')[0].toLowerCase())?TEAMS.find(t=>x.includes(t.toLowerCase())):null};
 function lobby(c){return rooms(c).map(x=>{const id=c.id+'/'+x.session,k=id+(x.exact?'!':''),open=RS.open1===id,l=RS.cars[k],who=done(c).filter(([,r])=>r.session===x.session).map(([t])=>t),cl=Object.entries(x.sofs||{}),top=l?.[0];
  return el('div',{className:'plan rsm'},el('b',{textContent:['Sala'+(who.length?' de '+who.join(' y '):''),split(x),sof(x)].filter(Boolean).join(' · ')}),
   el('small',{textContent:`${x.cars} coches.${cl.length>1?' '+cl.map(([n,v])=>`${n} ${v}`).join(', ')+'.':''}${x.exact?' Resultado oficial de iRacing.':' El simulador no dice el split y el SOF está calculado. Con el archivo de iRacing salen los oficiales.'}`}),
   el('div',{className:'row'},act('rs-sala'+x.session,open?'Cerrar la sala':'Ver toda la sala',()=>{RS.open1=open?'':id;if(!open&&!l)post('/api/sala',{carrera:c.id,sesion:x.session}).then(r=>r.json()).then(r=>{RS.cars[k]=r;RS.paint()}).catch(e=>flash(e.message));RS.paint()},{'aria-expanded':open})),
   ...(open?[l?el('div',{className:'rsw'},el('table',{},el('thead',{},el('tr',{},...['Puesto',...(cl.length>1?['Clase']:[]),'N.º','Equipo','Coche','Vueltas','Diferencia','Mejor vuelta','Inc.','iRating'].map(t=>el('th',{textContent:t})))),
     el('tbody',{},...l.map(r=>{const t=ours(r.name),d=top.laps-r.laps;return el('tr',{className:t?'us':'',style:t?`--team:${TINT[t]}`:''},...[r.place,...(cl.length>1?[`${r.classPlace} ${r.class}`]:[]),r.number].map(v=>el('td',{textContent:v})),el('td',{},r.name,...(r.drivers.length?[el('small',{textContent:r.drivers.join(', ')})]:[])),...[r.car,r.laps,r===top?'':d>0?`${d} v.`:r.gap>0?'+'+f(r.gap,1)+' s':'',mmss(r.best),r.incidents,r.rating||''].map(v=>el('td',{textContent:v})))})))):el('p',{className:'empty',textContent:'Cargando…'})]:[]))})}
 // El archivo de «Export Results» trae mucho más de lo que hace falta: aquí se deja en los datos de la carrera.
 const official=t=>{const j=JSON.parse(t),d=j.data||j,all=d.session_results,race=all?.find(x=>x.simsession_number===0)||all?.find(x=>/race|feature/i.test(x.simsession_name||''));if(!d.subsession_id||!race?.results?.length)throw Error('Ese archivo no es un resultado de carrera de iRacing');
  const name=x=>x.car_class_short_name||x.car_class_name||'',sp=[...(d.session_splits||[])].sort((a,b)=>b.event_strength_of_field-a.event_strength_of_field),at=sp.findIndex(x=>x.subsession_id===d.subsession_id),avg=x=>{const l=(x.driver_results?.length?x.driver_results:[x]).map(y=>y.oldi_rating).filter(y=>y>0);return l.length?Math.round(l.reduce((a,b)=>a+b)/l.length):0},n=v=>Number.isFinite(v)?Math.max(0,Math.round(v)):0;
  return {session:d.subsession_id,series:d.series_name||d.session_name||'',track:[d.track?.track_name,d.track?.config_name].filter(Boolean).join(' '),start:d.start_time,minutes:0,sof:n(d.event_strength_of_field),sofs:Object.fromEntries((d.car_classes||[]).filter(x=>x.strength_of_field>0).map(x=>[x.short_name||x.name||'',n(x.strength_of_field)])),split:at+1,splits:sp.length,
   rows:race.results.map(x=>({place:x.finish_position+1,classPlace:(x.finish_position_in_class??x.finish_position)+1,class:name(x),number:String(x.livery?.car_number??''),name:x.display_name||'',car:x.car_name||'',laps:n(x.laps_complete),incidents:n(x.incidents),best:x.best_lap_time>0?x.best_lap_time/1e4:0,gap:x.interval>0?x.interval/1e4:0,rating:avg(x),drivers:(x.driver_results||[]).map(y=>y.display_name||'')}))}};
 const upload=()=>{const i=el('input',{type:'file',accept:'.json,application/json',hidden:true,async onchange(){const file=i.files[0];if(!file)return;try{if(file.size>2e7)throw Error('Ese archivo es demasiado grande');let o;try{o=official(await file.text())}catch(e){throw e instanceof SyntaxError?Error('Ese archivo no es un resultado de iRacing. Tiene que ser el .json de «Export Results»'):e}
   const j=await(await post('/api/sala-archivo',o)).json();RS.cars={};got(j);setTimeout(RS.load,2500);const id=Object.keys(j.rooms).find(r=>j.rooms[r].some(x=>x.session===o.session));if(id)RS.open(id);flash('Resultado oficial guardado')}catch(e){flash(e.message);RS.load()}}});
  return el('div',{className:'row'},i,act('rs-file','Cargar resultado de iRacing',()=>i.click()),el('small',{textContent:'En iRacing, abre el resultado de la carrera, pulsa «Export Results» y elige aquí ese archivo. Trae el SOF y el split oficiales.'}))};
 // El recuento de la temporada: solo cuentan las acabadas.
 const tally=l=>TEAMS.map(t=>{const r=l.map(c=>info(c.id).results[t]).filter(x=>x?.final);if(!r.length)return null;const w=r.filter(x=>x.place===1).length,p=r.filter(x=>x.place<4).length,n=(k,a,b)=>`${k} ${k===1?a:b}`;return el('span',{style:`--team:${TINT[t]}`},el('b',{textContent:t}),` ${n(r.length,'carrera','carreras')}, ${n(w,'victoria','victorias')}, ${n(p,'podio','podios')}, mejor puesto P${Math.min(...r.map(x=>x.place))}`)}).filter(Boolean);

 function plan(c){if(c.other)return [el('div',{className:'row'},act('rs-back','Volver al calendario',()=>RS.open(''))),el('h2',{textContent:c.carrera}),el('p',{className:'empty',textContent:[c.horas&&caLong(c.horas),new Date(c.salidas[0].utc).toLocaleDateString('es-ES',{day:'numeric',month:'long',timeZone:'Europe/Madrid'})].filter(Boolean).join('. ')+'.'}),score(c)];const i=info(c.id),p=i.plan;return [el('div',{className:'row'},act('rs-back','Volver al calendario',()=>RS.open(''))),logo(c,true),el('h2',{textContent:c.carrera}),el('p',{className:'empty',textContent:`${c.circuito}. ${caLong(c.horas)}. ${c.clases.join(', ')}. Mínimo ${c.pilotosMinimo} ${c.pilotosMinimo>1?'pilotos':'piloto'} por coche.`}),...(begun(c)||done(c).length?[score(c)]:[]),
   ...(c.horasConfirmadas||over(c)?[]:[el('p',{className:'empty guess',textContent:'iRacing aún no ha publicado las horas de salida. Son las de la edición anterior.'})]),
   ...(p.problem?[el('p',{className:'empty guess',textContent:p.problem+'.'})]:[]),...(p.teams.length?p.teams.map(t=>team(c,t)):[el('p',{className:'empty',textContent:'El planning sale en cuanto alguien diga que va.'})]),
   ...(p.out.length?[el('p',{className:'empty guess',textContent:'Sin sitio con las clases que han marcado: '+p.out.map(name).join(', ')+'. Marca otra clase o ponles equipo a mano.'})]:[]),el('h2',{textContent:'Quién corre'}),people(c)]}

 // RS.phone solo está en la app: es lo que enseña el código para abrir esto mismo en el móvil. La página del móvil no lo lleva.
 const phone=()=>RS.phone&&RS.d.ready?[act('rs-phone',RS.qr?'Cerrar':'Abrir en el móvil',()=>{RS.qr=!RS.qr;RS.paint()},{'aria-expanded':!!RS.qr}),...(RS.qr?[RS.phone()]:[])]:[];
 RS.open=id=>{RS.race=id;RS.who=RS.score='';RS.paint();$('#work').scrollTop=0};
 RS.paint=()=>{if($('#t-resistencia').hidden)return;const a=document.activeElement,typing=a&&RS.body.contains(a)&&a.matches('input,select');if(typing){RS.late=true;return}RS.late=false;const keep=RS.body.contains(a)?a.id:'';
  const d=RS.d;put(RS.now,'textContent',!d?'':S?.ranking?.code==='mal'?`El código ${S.config.rankCode} no existe, así que nadie más verá esto. Corrígelo en «Ranking».`:d.error||(d.waiting?'Enviando tus cambios…':''));RS.undo.hidden=!d?.undo;if(!RS.cal)return;
  const now=Date.now(),l=RS.cal.carreras.map(c=>({...c,left:c.salidas.filter(s=>Date.parse(s.utc)+ms(c)+36e5>now)})).filter(c=>c.left.length).sort((a,b)=>Date.parse(a.left[0].utc)-Date.parse(b.left[0].utc)),past=[...RS.cal.carreras.filter(over).map(c=>({...c,left:[]})),...loose()].sort((a,b)=>Date.parse(b.salidas.at(-1).utc)-Date.parse(a.salidas.at(-1).utc)),one=RS.race&&d?.ready&&[...RS.cal.carreras,...loose()].find(c=>c.id===RS.race);
  RS.head.hidden=!!one;RS.head.textContent=l.length?'GT3, LMP2 y GTP. Todas las horas son de España.':'No quedan carreras en el calendario.';
  if(one)RS.body.replaceChildren(...plan(one));
  else{const ours=l.filter(c=>info(c.id).votes.some(v=>v.va==='si')),kinds=[...new Set(l.map(c=>c.tipo))].sort(),show=RS.v==='-'?past:RS.v==='*'?ours:RS.v?l.filter(c=>c.tipo===RS.v):[...loose().filter(c=>done(c).some(([t,r])=>live(c,r))),...l],few=RS.all?show:show.slice(0,8),p=pilot(d?.me);
   RS.body.replaceChildren(...(!d?[]:d.ready?[...roster(),el('div',{className:'row'},...(p?[]:[el('input',{type:'text',id:'rs-name','aria-label':'Tu nombre',placeholder:'Tu nombre',maxLength:40,value:S?.config.driverName||'',onchange(){if(this.value.trim())setMe({nombre:this.value.trim()})}})]),...phone())]
     :[el('div',{className:'plan'},'Para decir si corres y ver el planning hace falta el código de tu equipo.',el('div',{className:'row'},act('rs-code','Poner el código',()=>{$('#b-ranking').click();$('#c-rankCode').focus()})))]),
    el('div',{className:'row'},...(l.length?['',...(ours.length?['*']:[]),...kinds]:[]).concat(past.length?['-']:[]).map(k=>btn('rs-k'+k,k==='-'?`Resultados (${past.length})`:k==='*'?`Las nuestras (${ours.length})`:k||'Todas',k===RS.v,()=>{RS.v=k;RS.all=false;RS.paint()}))),...(RS.v==='-'?[...(d?.ready?[upload()]:[]),el('div',{className:'rsr'},...tally(past))]:[]),...few.map(card),
    ...(show.length>8?[act('rs-more',RS.all?'Ver menos':`Ver las ${show.length}`,()=>{RS.all=!RS.all;RS.paint()},{style:'margin-top:12px'})]:[]))}
  if(keep)document.getElementById(keep)?.focus({preventScroll:true})};
 RS.body.addEventListener('focusout',()=>setTimeout(()=>RS.late&&RS.paint()));}

// --- entrar
const home=()=>location.href.split('#')[0],link=id=>home()+'#'+E.code+(id?'.'+id:'');
const ask=(title,text,...k)=>{$('#t-resistencia').hidden=true;$('#in').hidden=false;$('#in').replaceChildren(el('h2',{textContent:title}),el('p',{className:'empty',textContent:text}),...k)};
function askCode(msg=''){const i=el('input',{type:'text',placeholder:'Código del equipo',autocomplete:'off',autocapitalize:'characters','aria-label':'Código del equipo'});
 ask('Resistencias','Pon el código de tu equipo. Es el mismo de la app, en «Ranking».',el('form',{onsubmit(e){e.preventDefault();if(tidy(i.value).length<3)return flash('Pon el código entero');start(i.value,'',true)}},i,el('button',{className:'btn on',textContent:'Entrar'})),el('p',{className:'guess',role:'alert',textContent:msg}))}
function askWho(){const i=el('input',{type:'text',placeholder:'Tu nombre',maxLength:40,'aria-label':'Tu nombre'}),l=E.pilots(),be=id=>{E.me=id;enter()};
 ask('¿Quién eres?',l.length?'Si ya usas la app, toca tu nombre: así no sales dos veces.':'Escribe tu nombre para apuntarte.',el('div',{className:'who'},...l.map(p=>el('button',{className:'btn',onclick:()=>be(p.id)},p.name.replace(/(^|\s)\p{Ll}/gu,x=>x.toUpperCase()),...(p.rating?[el('small',{textContent:p.rating})]:[])))),
  el('form',{onsubmit(e){e.preventDefault();const n=i.value.trim();if(!n)return;const same=l.find(p=>plainT(p.name)===plainT(n));if(same)return be(same.id);const id=newId(4);E.me=id;E.write([{clave:'piloto/'+id,valor:{nombre:n,irating:0}}],true);enter()}},i,el('button',{className:'btn on',textContent:l.length?'No estoy: apuntarme':'Apuntarme'})))}
function enter(){try{localStorage.setItem('yo',JSON.stringify({codigo:E.code,id:E.me}))}catch{}
 history.replaceState(null,'',link(E.me));      // al guardarla en la pantalla de inicio, el iPhone abre esta misma dirección y no pregunta otra vez
 $('#in').hidden=true;$('#t-resistencia').hidden=false;$('#foot').hidden=false;RS.at=0;RS.show()}
async function start(code,id,typed){
 ask('Resistencias','Cargando…');E=await new Equipo(code,id,{...CONF,brand:'Electric Motorsport'}).open();if(!E.pilots().length||typed||!id)await E.sync(0);
 if(typed&&!E.error&&!Object.keys(E.s.datos).length){const c=E.code;ask('¿Equipo nuevo?',`Con el código ${c} no hay nada todavía. Si tu equipo ya lo usa, revisa que esté bien escrito.`,el('div',{className:'who'},el('button',{className:'btn on',textContent:'Corregir el código',onclick:()=>askCode()}),el('button',{className:'btn',textContent:'Es correcto, seguir',onclick:askWho})));return}
 if(typed&&E.error&&!E.pilots().length)return askCode(E.error+'.');
 id&&(E.pilots().some(p=>p.ids.includes(id))||E.error)?enter():askWho()}
function go(){const m=decodeURIComponent(location.hash.slice(1)).match(/^([A-Za-z0-9]{3,24})(?:\.([a-f0-9]{8}))?$/);let s;try{s=JSON.parse(localStorage.getItem('yo'))}catch{}
 const code=m?tidy(m[1]):s?.codigo;if(!code)return askCode();start(code,m?.[2]||(s?.codigo===code?s.id:''))}
$('#b-share').onclick=()=>{const d={title:document.title,text:'Resistencias del equipo: di si corres y mira el planning',url:link()};navigator.share?navigator.share(d).catch(()=>{}):navigator.clipboard.writeText(d.url).then(()=>flash('Enlace copiado. Pásalo a tu equipo'),()=>flash('No se ha podido copiar'))};
$('#b-who').onclick=()=>{$('#foot').hidden=true;askWho()};
// El botón de atrás del móvil vuelve al calendario en vez de cerrar la página.
{const open=RS.open;let inside=false;RS.open=id=>{if(id){if(!inside)history.pushState(null,'');inside=true;open(id)}else if(inside)history.back();else open('')};addEventListener('popstate',()=>{if(inside){inside=false;open('')}})}
addEventListener('visibilitychange',()=>{if(!document.hidden&&E&&!$('#t-resistencia').hidden)RS.show()});addEventListener('online',()=>{if(E){E.at=0;RS.load()}});addEventListener('hashchange',()=>{if(!location.hash.includes(E?.code))location.reload()});
go();

// Capture the original shell before any organizer data is drawn into controls.
(() => {
  const J=window.J, d=J.data;
  const pristine=document.documentElement.cloneNode(true);
  const scope=String(d.id||d.title)+':'+d.version+':'+(d.public?'group':'owner');
  const key='journai:6:'+scope+':'+(d.snapshot||'main');
  const undo=[], redo=[], limit=15;
  let warned=false;
  const clone=v=>JSON.parse(JSON.stringify(v));
  const arr=x=>Array.isArray(x)?x:[];
  const msg=text=>J.notify(text);
  const record=v=>!!v && typeof v==='object' && !Array.isArray(v);
  const inRange=(v,max)=>Number.isInteger(v)&&v>=0&&v<max;
  const amount=v=>Number.isFinite(v)&&v>=0&&v<=99999999;
  const date=v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
  const statuses=['unknown','sent','quoted','available','unavailable','booked','rejected'];
  const numbers=(o,keys)=>keys.split(' ').every(k=>o[k]==null || amount(o[k]));
  const bools=(o,keys)=>keys.split(' ').every(k=>o[k]==null || typeof o[k]==='boolean');
  function offerOK(key,x,termCount){
    if(!/^(0|[1-9]\d*):(0|[1-9]\d*)$/.test(key))return false;
    const [i,t]=key.split(':').map(Number);
    return inRange(i,d.lodgings.length)&&inRange(t,termCount) &&
      statuses.includes(x.status??'unknown') && numbers(x,'price deposit beds parking walk rooms baths standard review comfort flex') &&
      bools(x,'noSofa singles') && (x.terms==null || typeof x.terms==='string') &&
      (!x.checked || date(x.checked)) && (!x.expires || date(x.expires)) &&
      !(x.checked && x.expires && x.expires<x.checked) && !(x.price && x.deposit>x.price);
  }
  function checked(s){
    const stack=[s];
    while(stack.length){
      const o=stack.pop();
      if(o && typeof o==='object'){
        for(const [k,v] of Object.entries(o)){
          if(['__proto__','prototype','constructor'].includes(k))return false;
          stack.push(v);
        }
      }
    }
    if(!record(s) || !J.validate(s))return false;
    const b=s.budget, termCount=J.terms(s).length;
    return s.members.every((m,i)=>
      inRange(m.car??0,s.cars+1) && inRange(m.partner??0,s.members.length+1) && m.partner!==i+1 &&
      (m.room==null || typeof m.room==='string') && bools(m,'confirmed driver') && numbers(m,'paid extras') &&
      (!d.public || (m.name==='Osoba '+(i+1) && !m.room && !m.car && !m.partner && !m.paid && !m.extras))) &&
      numbers(b,'food policy reserve fuel km road consumption activeExtra passiveExtra') &&
      (b.vehicles==null || (Array.isArray(b.vehicles)&&b.vehicles.length<=100 &&
        b.vehicles.every(v=>v==null||record(v)&&numbers(v,'fuel km road consumption seats')))) &&
      Object.entries(s.offers).every(([k,v])=>!d.public&&offerOK(k,v,termCount)) &&
      Object.values(s.checked).every(x=>typeof x==='boolean') &&
      ['townFilter','staySearch','stayStatus','stayPrice','stayOrder','fitFilter'].every(k=>s[k]==null||typeof s[k]==='string');
  }
  function apply(s){
    const next=clone(s);
    for(const k of Object.keys(J.s)) delete J.s[k];
    Object.assign(J.s,{customStarts:[]},next);
  }
  function remember(a,s){
    a.push(clone(s));
    if(a.length>limit)a.shift();
  }
  function persist(){
    try {
      localStorage.setItem(key,JSON.stringify(J.s));
      J.saved=true;
    } catch {
      J.saved=false;
      if(!warned){
        warned=true;
        msg('Brak zapisu w tej przeglądarce. Pobierz JSON lub HTML przed zamknięciem.');
      }
    }
  }
  J.persist=previous=>{
    if(previous && JSON.stringify(previous)!==JSON.stringify(J.s)){
      remember(undo,previous);
      redo.length=0;
    }
    persist();
  };
  J.restore=()=>{
    if(checked(d.state))apply(d.state);
    try {
      const raw=localStorage.getItem(key);
      if(!raw)return;
      const s=JSON.parse(raw);
      if(!checked(s))throw Error();
      apply(s);
      J.saved=true;
    } catch {
      msg('Nie odczytano lokalnych zmian. Użyto planu z pliku.');
    }
  };
  function step(from,to){
    if(!from.length)return msg('Brak kolejnych zmian.');
    remember(to,J.s);
    apply(from.pop());
    persist();
    J.render();
  }
  J.undo=()=>step(undo,redo);
  J.redo=()=>step(redo,undo);
  function replace(next){
    const previous=clone(J.s);
    apply(next);
    try { J.render() }
    catch (err) { apply(previous); J.render(); throw err }
    J.persist(previous);
  }
  J.reset=()=>{
    if(confirm('Wrócić do planu zapisanego w pliku? Lokalne zmiany można cofnąć do zamknięcia strony.'))
      replace(checked(d.state)?d.state:J.defaults());
  };
  // Only indexes from a full export are meaningful. Do not copy previous public rates or plans.
  const period=t=>date(t?.start)&&date(t?.end)&&t.end>=t.start?t.start+'/'+t.end:null;
  function translate(oldRows,newRows,identity){
    const oldKeys=oldRows.map(identity), newKeys=newRows.map(identity);
    for(const keys of [oldKeys,newKeys]){
      if(keys.some(k=>typeof k!=='string'||!k.trim()) || new Set(keys).size!==keys.length)return null;
    }
    const target=new Map(newKeys.map((k,i)=>[k,i]));
    const indices=oldKeys.map(k=>target.get(k));
    return indices.includes(undefined)?null:indices;
  }
  function migrate(doc){
    const src=doc.state, defaults=J.defaults();
    if(!d.id || d.public || !record(src) || !Array.isArray(doc.lodgings) || !Array.isArray(doc.terms) ||
       !Array.isArray(doc.days) || !Array.isArray(src.compare) || !record(src.offers) || !record(src.checked) ||
       !Array.isArray(src.members) || !Array.isArray(src.passes) || !Array.isArray(src.local) ||
       doc.days.length!==d.days.length || doc.profile!==d.profile ||
       (doc.calculator?.passive??0)!==(d.calculator?.passive??0) ||
       !!doc.calculator?.cars!==!!d.calculator?.cars) return null;
    const hotels=translate(doc.lodgings,d.lodgings,h=>h?.id);
    // Keep extra dates even after a base-list reorder. A newly published variant
    // absorbs an identical custom period, but never a quote for a different stay.
    const before=J.terms(src,doc.terms);
    const nights=t=>Date.parse(t?.end)-Date.parse(t?.start);
    if(!before||!doc.terms.length||src.customStarts?.length&&nights(doc.terms[0])!==nights(d.terms[0]))return null;
    const customStarts=(src.customStarts||[]).filter(start=>!d.terms.some(t=>t.start===start));
    const terms=translate(before,J.terms({customStarts}),period);
    if(!hotels || !terms || !inRange(src.term,terms.length) || !inRange(src.focus,Math.max(1,hotels.length)) ||
      !(src.hotel===-1||inRange(src.hotel,hotels.length)) || src.compare.some(i=>!inRange(i,hotels.length)))return null;
    // A changed accommodation configuration can invalidate the quoted amount even under the same id.
    if(hotels.some((k,i)=>doc.lodgings[i].units!==d.lodgings[k].units))return null;
    if(src.passes.some((days,i)=>days>0 && (src.local[i]?doc.localPassLabel!==d.localPassLabel:doc.passLabel!==d.passLabel)))return null;
    const offers={};
    for(const [key,value] of Object.entries(src.offers)){
      if(!/^(0|[1-9]\d*):(0|[1-9]\d*)$/.test(key))return null;
      const [hotel,term]=key.split(':').map(Number);
      if(!inRange(hotel,hotels.length)||!inRange(term,terms.length))return null;
      offers[hotels[hotel]+':'+terms[term]]=value;
    }
    const tasks=new Set(Object.values(d.checklists||{}).flat());
    const checked=Object.fromEntries(Object.entries(src.checked).filter(([k])=>tasks.has(k)));
    // Activity keys include an array index. Even an unchanged day id is insufficient to migrate them.
    return {...defaults,customStarts,term:terms[src.term],hotel:src.hotel<0?-1:hotels[src.hotel],
      focus:hotels[src.focus]??defaults.focus,compare:src.compare.map(i=>hotels[i]),checked,offers,
      members:src.members,cars:src.cars,rate:src.rate,passes:src.passes,local:src.local,budget:src.budget,theme:src.theme};
  }
  function sameLayout(doc){
    const match=(a,b,key)=>Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>key(x)===key(b[i]));
    return match(doc.terms,d.terms,period) &&
      match(doc.lodgings,d.lodgings,h=>JSON.stringify([h.id,h.name,h.units])) &&
      match(doc.days,d.days,x=>JSON.stringify([x.id,x.items,x.labels]));
  }
  function confirmation(next,prev){
    const describe=s=>[J.terms(s)[s.term].label,d.lodgings[s.hotel]?.name||'bez wybranego noclegu',
      'auta: '+s.cars,'wpisy ofert: '+Object.keys(s.offers).length].join(' · ');
    const skipped=prev?Object.keys(prev.state.checked).filter(k=>prev.state.checked[k]&&!next.checked[k]).length:0;
    return [
      prev?'Przenieść ustawienia z v'+prev.version+' do v'+d.version+'?':'Wczytać zapisane ustawienia?',
      'Teraz: '+describe(J.s),
      'Po wczytaniu: '+describe(next),
      prev?'Sprawdź, czy to ta sama grupa ('+d.people+' os.). Przeniesiesz skład, rozliczenia, karnety, kurs, koszty, oferty i zgodne zadania. Oferty przypisano wg obiektu i dat; sprawdź ich ważność.':'',
      prev?'Zostają nowe cenniki i plan. Reset kolejności dni i punktów, widoku oraz filtrów. Pominięte odhaczone zadania: '+skipped+'.':'',
      'Zastąpisz obecne ustawienia. Możesz to cofnąć do zamknięcia strony.'
    ].filter(Boolean).join('\n\n');
  }
  J.loadJSON=async file=>{
    if(!file)return;
    try {
      if(file.size>100*1024*1024)throw Error();
      const doc=JSON.parse(await file.text());
      if(doc.id!==d.id || doc.schema!==d.schema || !!doc.public!==!!d.public || doc.people!==d.people ||
        (!d.id && doc.title!==d.title) || !!doc.demo!==!!d.demo || !!doc.lite!==!!d.lite)throw Error();
      if(!record(doc.state))return msg('Brak ustawień. W poprzednim HTML wybierz „Plik i eksport → Eksport JSON”.');
      const previous=!d.public && doc.version===d.version-1 && doc.version>=1;
      if(!previous && doc.version!==d.version)return msg(d.public?'Wymagana ta sama wersja kopii grupowej.':'Wybierz zapis tej lub poprzedniej wersji planu.');
      const next=previous?migrate(doc):sameLayout(doc)?doc.state:null;
      if(!next)return msg('Nie można bezpiecznie dopasować terminów, noclegów lub składu grupy. Nic nie zmieniono.');
      if(!checked(next))throw Error();
      if(confirm(confirmation(next,previous?doc:null))){
        replace(next);
        msg(previous?'Przeniesiono ustawienia. Sprawdź ceny i ważność ofert.':'Wczytano zapisany wariant.');
      }
    } catch {
      msg('Niepoprawny zapis. Wybierz zgodny eksport JSON tej samej podróży, liczby osób i roli.');
    }
  };
  const clean=text=>String(text??'').replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/ig,'[kontakt]')
    .replace(/\+\d[\d ()-]{7,}\d/g,'[telefon]');
  const fields=(row,keys)=>Object.fromEntries(keys.split(' ').filter(k=>row?.[k]!=null && typeof row[k]!=='object')
    .map(k=>[k,typeof row[k]==='string'?clean(row[k]):row[k]]));
  const visible=x=>x&&!x.private&&x.public!==false&&x.visibility!=='private';
  const narrative=xs=>arr(xs).filter(x=>typeof x==='string').map(clean);
  // Never send personal account, session or signed download URLs in a group copy.
  function publicURL(url){
    try {
      const u=new URL(url);
      if(!['http:','https:'].includes(u.protocol)||u.username||u.password||/@/.test(decodeURIComponent(u.pathname)))return '';
      if(/^(mail\.google\.com|outlook\.(live|office)\.com)$/i.test(u.hostname))return '';
      for(const key of [...u.searchParams.keys()]){
        if(!/^(lang_id|lang|page_id|page|season|article|id|v|cHash)$/i.test(key) ||
          u.searchParams.getAll(key).some(x=>!/^[\w.-]{1,48}$/.test(x)))u.searchParams.delete(key);
      }
      u.hash='';
      return u.href;
    }catch{return ''}
  }
  const picture=x=>typeof x==='string' && /^data:image\/(png|jpe?g|webp|avif);base64,[a-z0-9+/=]+$/i.test(x);
  // A short trip discriminator for filenames, not an authentication token.
  const code=Array.from(String(d.id||d.title)).reduce((h,ch)=>Math.imul(h^ch.codePointAt(0),16777619)>>>0,2166136261)
    .toString(16).padStart(8,'0');
  function participant(){
    const out=fields(d,'id version schema title start end people baseHotel profile kind currency demo lite passLabel localPassLabel localPassNote');
    out.public=true;
    if(!d.public)out.id='group-'+code;
    out.status='Kopia grupowa · ceny publiczne, bez wpłat i prywatnych ofert';
    out.cover=visible(d.cover)?fields(d.cover,'region headline subtitle mountains'):{};
    if(visible(d.budgetTarget))out.budgetTarget=fields(d.budgetTarget,'min max currency');
    if(picture(d.hero)&&visible(d.cover)&&!d.heroPrivate&&!d.lodgings.some(h=>!visible(h)&&arr(h.photos).includes(d.hero))){
      out.hero=d.hero;
      out.heroCredit=clean(d.heroCredit);
    }
    out.terms=arr(d.terms).map(t=>fields(t,'start end label id'));
    // Keep an empty slot for a private day so later dates cannot slide backwards.
    out.days=arr(d.days).map((r,i)=>visible(r)?{
      ...fields(r,'id title date planB'), items:narrative(r.items), labels:narrative(r.labels), maps:narrative(r.maps),
      variants:arr(r.variants).filter(visible).map(v=>({title:clean(v.title),items:narrative(v.items)}))
    }:{id:'hidden-day-'+code+'-'+i,title:'Dzień bez wspólnego programu',items:[],labels:[],maps:[]});
    out.sections=arr(d.sections).filter(x=>visible(x)&&x.id!=='quote'&&['W drodze','Pakowanie'].includes(x.group))
      .map(x=>({...fields(x,'id title group'),items:narrative(x.items)}));
    out.checklists=Object.fromEntries(Object.entries(d.checklists||{}).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[clean(k),narrative(v)]));
    out.places=arr(d.places).filter(visible).map(x=>fields(x,'name query lat lon'));
    out.sources=arr(d.sources).filter(x=>visible(x)&&!/^MAIL/i.test(x.id))
      .map(x=>({...fields(x,'id title checked status'),url:publicURL(x.url)})).filter(x=>x.url);
    out.constraints=fields(d.constraints,'maxWalk noSofa singles');
    out.calculator=fields(d.calculator,'nights passive rate tax pass cars km consumption fuel road common food policy activeExtra passiveExtra seats reserve');
    out.costs=arr(d.costs).filter(visible).map(x=>fields(x,'id label unit qty currency'));
    for(const k of ['passRates','localPassRates'])if(Array.isArray(d[k]))out[k]=d[k].map(p=>Number.isFinite(p)?p:null);
    out.lodgings=arr(d.lodgings).map(h=>visible(h)?{
      ...fields(h,'id name lat lon town address lift source units priceNote includesTax'), photos:arr(h.photos).filter(picture),
      images:arr(h.images).map(publicURL).filter(Boolean),prices:arr(h.prices).map(x=>Number.isFinite(x)?x:null),
      verified:fields(h.verified,'beds parking walk rooms baths singles noSofa')
    }:{name:'Nocleg prywatny',prices:out.terms.map(()=>null)});
    if(visible(d.atlas)){
      out.atlas={...fields(d.atlas,'extent zoom'),origin:arr(d.atlas.origin).filter(Number.isFinite),
        paths:arr(d.atlas.paths).map(p=>fields(p,'d fill stroke width')),
        lifts:arr(d.atlas.lifts).map(([label,x,y])=>[clean(label),x,y])};
    }
    const s=J.s, state=J.defaults();
    state.customStarts=[...(s.customStarts||[])];
    state.members=arr(s.members).map((m,i)=>({name:'Osoba '+(i+1),active:!!m.active,car:0,driver:false,room:''}));
    state.passes=arr(s.passes).map(v=>Number.isInteger(v)?v:0);
    state.local=arr(s.local).map(Boolean);
    state.budget=fields(s.budget,'food policy reserve fuel km road consumption activeExtra passiveExtra');
    state.budget.vehicles=arr(s.budget?.vehicles).map(v=>fields(v,'fuel km road consumption seats'));
    for(const k of ['term','day','cars','rate','hotel','focus'])if(Number.isFinite(s[k]))state[k]=s[k];
    if(arr(d.days).every(visible)){
      const ids=new Set(out.days.map(x=>x.id));
      const keys=new Set(out.days.flatMap(x=>x.items.map((_,i)=>JSON.stringify([x.id,i]))));
      const order=arr(s.dayOrder).filter(k=>ids.has(k));
      state.dayOrder=order.length===ids.size && order.length?order:null;
      state.activityOrder=s.activityOrder
        ? Object.fromEntries([...ids].map(id=>[id,arr(s.activityOrder[id]).filter(k=>keys.has(k))]))
        : null;
    } else state.day=0;
    state.offers={};state.checked={};
    if(d.public)for(const task of Object.values(out.checklists).flat()){
      if(s.checked[task]===true)state.checked[task]=true;
    }
    out.state=state;
    return out;
  }
  function save(content,type,ext,group,name){
    const href=URL.createObjectURL(new Blob([content],{type:type+';charset=UTF-8'}));
    const a=document.createElement('a');
    a.href=href;
    a.download=name||'JournAI-'+code+'-v'+d.version+'-'+(group?'grupa':'organizator')+'.'+ext;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(href),30000);
  }
  J.saveJSON=()=>{
    const payload=d.public?participant():{...d,state:J.s};
    save(JSON.stringify(payload,null,2),'application/json','json',!!d.public);
  };
  function output(payload,group,name) {
    const shell=pristine.cloneNode(true);
    shell.querySelector('#trip').textContent=JSON.stringify(payload).replace(/</g,'\\u003c');
    save('<!doctype html>\n'+shell.outerHTML,'text/html','html',group,name);
  }
  if(d.demo && !d.public)J.downloadPlan=plan=>output(plan,false,'JournAI-plan-'+plan.start+'.html');
  J.saveHTML=(publicMode=false)=>{
    const group=!!(publicMode||d.public);
    if(group&&!d.public&&!confirm('Kopia grupowa pominie dane uczestników, przydziały, wpłaty, osobiste dopłaty, odhaczenia i prywatne oferty. Wracają ceny publiczne i równy podział dojazdu. Sprawdź teksty, zdjęcia oraz linki przed udostępnieniem. Pobrać?'))return;
    const payload=group?participant():{...d,state:J.s};
    // A unique scope keeps previously edited local copies from masking the new snapshot.
    payload.snapshot=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    output(payload,group);
  };
})();

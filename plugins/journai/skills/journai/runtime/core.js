(() => {
  const d=JSON.parse(document.getElementById('trip').textContent);
  const callbacks=[], J=window.J={data:d};
  const e=J.e=x=>String(x??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&#39;','"':'&quot;'}[k]));
  J.link=(url,label)=>d.demo?'':/^https?:\/\/[^\s]+$/i.test(url)?'<a href="'+e(url)+'" target="_blank" rel="noopener noreferrer">'+e(label)+'</a>':e(label);
  const refs=new Map(d.sources.map(x=>[x.id,x]));
  J.rich=text=>e(text).replace(/\[([a-zA-Z0-9_-]+)\]/g,(_,id)=>{
    const x=refs.get(id);return x&&/^https?:\/\//i.test(x.url)?'<a class="source" href="'+e(x.url)+'" target="_blank" rel="noopener noreferrer" title="'+e(x.title)+'" aria-label="'+e(x.title)+'">↗</a>':e('['+id+']');
  });
  J.mount=(id,html)=>{const el=document.getElementById(id);if(el)el.innerHTML=html};
  J.onRender=fn=>callbacks.push(fn);
  J.render=()=>callbacks.forEach(f=>f());
  let timer;
  J.notify=text=>{
    const el=document.getElementById('notice');
    el.textContent=text;el.hidden=false;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,4400);
  };
  J.defaults=()=>{
    const c=d.calculator||{},n=d.people||1;
    return {term:0,customStarts:[],cars:c.cars??0,rate:c.rate||1,hotel:d.lodgings.length?(d.baseHotel??0):-1,focus:d.baseHotel??0,
      members:Array.from({length:n},(_,i)=>({name:'Osoba '+(i+1),active:i<n-(c.passive||0),car:0,driver:false,room:''})),
      passes:Array(n).fill(0),local:Array(n).fill(false),passPerson:0,offers:{},checked:{},day:0,dayOrder:null,activityOrder:null,
      compare:[],budget:{},townFilter:'',fitFilter:'all',staySearch:'',stayStatus:'',stayPrice:'',page:'overview',theme:'auto',mobileMap:false};
  };
  J.s=J.defaults();
  // Base indexes belong to published prices. Append new periods in creation order;
  // sort only a display copy, never the keys of organizer quotes.
  J.maxCustom=30;
  const duration=Date.parse(d.terms[0].end)-Date.parse(d.terms[0].start);
  const months='sty lut mar kwi maj cze lip sie wrz paź lis gru'.split(' ');
  J.customTerm=start=>{
    if(typeof start!=='string'||!/^[1-9]\d{3}-\d\d-\d\d$/.test(start))return null;
    const from=new Date(start), to=new Date(from.getTime()+duration);
    if(!Number.isFinite(to.getTime())||duration<0||to.getUTCFullYear()>9999||from.toISOString().slice(0,10)!==start)return null;
    const end=to.toISOString().slice(0,10);
    const full=x=>x.getUTCDate()+' '+months[x.getUTCMonth()]+' '+x.getUTCFullYear();
    const left=from.getUTCFullYear()!==to.getUTCFullYear()?full(from):
      from.getUTCDate()+(from.getUTCMonth()===to.getUTCMonth()?'':' '+months[from.getUTCMonth()]);
    return {start,end,label:(duration?left+'–':'')+full(to),custom:true};
  };
  J.terms=(s=J.s,base=d.terms)=>{
    const {customStarts=[]}=s;
    if(!Array.isArray(customStarts)||customStarts.length>J.maxCustom)return null;
    if(!customStarts.length)return base;
    const result=base.slice(), seen=new Set(base.map(t=>t.start));
    for(const start of customStarts){
      const period=J.customTerm(start);
      if(!period||seen.has(start))return null;
      seen.add(start);result.push(period);
    }
    return result;
  };
  J.isCustom=(i=J.s.term)=>i>=d.terms.length;
  const idx=(v,size)=>Number.isInteger(v)&&v>=0&&v<size;
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  J.validate=s=>!!(obj(s)&&idx(s.term,J.terms(s)?.length)&&idx(s.cars,101)&&Number.isFinite(s.rate)&&s.rate>0&&
    (s.hotel===-1||idx(s.hotel,d.lodgings.length))&&idx(s.focus,Math.max(d.lodgings.length,1))&&
    Array.isArray(s.members)&&s.members.length===J.defaults().members.length&&s.members.every(m=>obj(m)&&typeof m.name==='string'&&typeof m.active==='boolean')&&
    Array.isArray(s.local)&&s.local.length===s.members.length&&s.local.every(x=>typeof x==='boolean')&&
    Array.isArray(s.passes)&&s.passes.length===s.members.length&&s.passes.every((x,i)=>idx(x,Math.max(1,(s.local[i]?d.localPassRates:d.passRates)?.length||0)))&&
    Array.isArray(s.compare)&&s.compare.length<=4&&s.compare.every(i=>idx(i,d.lodgings.length))&&
    obj(s.budget)&&obj(s.offers)&&obj(s.checked)&&Object.values(s.offers).every(x=>obj(x)&&(x.price==null||Number.isFinite(x.price)&&x.price>0))&&
    idx(s.day,Math.max(1,d.days.length))&&['light','auto','dark'].includes(s.theme));
  J.update=patch=>{
    const prev={...J.s},next={...J.s,...patch};
    if('customStarts' in patch && prev.customStarts?.some((v,i)=>next.customStarts?.[i]!==v))
      return J.notify('Nie można zmienić daty istniejącej oferty. Dodaj osobny termin.');
    if('cars' in patch&&patch.cars<prev.cars)next.members=next.members.map(m=>m.car>patch.cars?{...m,car:0,driver:false}:m);
    if(!J.validate(next))return J.notify('Sprawdź dane. Zmiana nie została zapisana.');
    Object.assign(J.s,next);
    const history=Object.keys(patch).some(k=>!['page','mobileMap','focus','day','passPerson','theme','townFilter','stayOrder','fitFilter','stayStatus','stayPrice','staySearch'].includes(k));
    J.persist(history?prev:null);J.render();
  };
  J.stayPartial=(i,t=J.s.term)=>d.lodgings[i]?.includesTax===false&&!J.s.offers[i+':'+t]?.price;
  J.stayEUR=function(i=J.s.hotel){
    const t=J.s.term,h=d.lodgings[i],o=J.s.offers[i+':'+t];
    if(!h||['unavailable','rejected'].includes(o?.status)||o?.expires&&o.status!=='booked'&&Date.parse(o.expires+'T23:59:59')<Date.now())return null;
    if(!arguments.length&&J.stayFit(i).failed.length)return null;
    const value=o?.price??(J.isCustom(t)?null:h.prices?.[t]);
    return Number.isFinite(value)&&value>0?value:null;
  };
})();

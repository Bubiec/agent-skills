// Use the live itinerary so date shifts, moved activities and plan B print exactly once.
(() => {
  const J = window.J, {e,rich} = J, d=J.data;
  const visible = x => x && !x.private && x.public!==false && x.visibility!=='private';
  const money = n => Number.isFinite(n) ? n.toLocaleString('pl-PL',{maximumFractionDigits:2})+' zł' : 'Do wyceny';
  const date = x => x.split('-').reverse().join('.');
  const itinerary=document.getElementById('itinerary');
  if(!itinerary)return;
  const head=document.createElement('header'), tail=document.createElement('section');
  head.id='jp-head'; tail.id='jp-tail';
  itinerary.before(head); itinerary.after(tail);
  function summary(){
    const s=J.s, t=J.terms()[s.term], h=d.lodgings[s.hotel];
    const range=date(t.start)+(t.end===t.start?'':' – '+date(t.end));
    const count=s.members.length+' os.'+(s.cars?' · auta: '+s.cars:'');
    const version='JournAI / '+(d.demo?'Dane fikcyjne':d.public?'Plan grupy':'Plan podróży')+' · v'+d.version;
    const field=(k,v)=>'<div><small>'+e(k)+'</small><b>'+e(v)+'</b></div>';
    const r=J.calculate(), ski=d.passRates?.length>1, selected=visible(h);
    const costs=[field(r.partial?'Grupa · bez podatku':'Razem · grupa',money(r.total))];
    if(selected||!d.lodgings.length&&r.stay>0)costs.push(field('Nocleg',money(r.stay)));
    if(s.cars)costs.push(field('Dojazd',money(r.drive)));
    if(ski)costs.push(field('Karnety',money(r.passTotal)));
    if(Number.isFinite(r.total)){
      const rest=Math.round((r.total-r.stay-r.drive-r.passTotal)*100)/100;
      if(rest>0&&costs.length>1&&(!h||selected))costs.push(field('Pozostałe',money(rest)));
      costs.push(field('Średnio / os.',money(r.total/s.members.length)));
    }
    const offer=s.offers[s.hotel+':'+s.term]||{};
    const booked=offer.status==='booked';
    const status=d.public?'Bez prywatnych ofert':booked?'Zarezerwowano':r.stay==null?'Do sprawdzenia':offer.price?'Wycena · bez rezerwacji':'Bez rezerwacji';
    const lodging=selected?'<div class="jp-stay"><strong>'+e(h.name)+'</strong> · '+
      e([h.address,h.town,h.lift,status].filter(Boolean).join(' · '))+'</div>':
      (d.lodgings.length?'<div class="jp-stay">Nocleg: '+(h?'adres prywatny':'do ustalenia')+'</div>':'');
    const note=selected&&r.stay==null?'Brak pełnej wyceny lub niespełnione wymagania.':
      (selected&&!offer.price&&h.priceNote?h.priceNote:'');
    return '<div class="jp-stripe"><b>'+e(version)+'</b><span>'+e(count)+'</span></div>'+
      '<div class="jp-title"><h1>'+e(d.title)+'</h1><b>'+e(range)+'</b></div>'+lodging+
      '<div class="jp-prices">'+costs.join('')+'</div>'+
      '<p class="jp-caption">Kwoty bez rezerwy. '+(t.custom?'Własny termin: sprawdź taryfy, rozkłady i rezerwacje. ':'')+e(note)+' '+(d.sources.length?'Źródła w planie HTML.':'')+'</p>';
  }
  function details(){
    const tasks=Object.entries(d.checklists||{}).filter(([,xs])=>xs.length);
    // Keep instructions for the road, not the tutorial or a duplicate packing list.
    const sections=d.sections.filter(x=>visible(x)&&x.id!=='quote'&&x.print!==false&&x.items?.length&&
      (x.print===true||!d.demo&&(x.group==='W drodze'||!x.group&&['guide','logistics'].includes(x.id)||
      !tasks.length&&(x.group==='Pakowanie'||x.id==='packing'))));
    const all=tasks.flatMap(([,xs])=>xs), done=t=>J.s.checked[t]===true;
    const packing=tasks.length?'<section class="jp-packing"><h2>Do sprawdzenia · '+all.filter(done).length+' / '+all.length+'</h2>'+
      '<div class="jp-list">'+tasks.map(([k,xs])=>'<section><h3>'+e(k)+'</h3>'+xs.map(t=>
        '<div class="jp-task"><span>'+(done(t)?'×':'')+'</span>'+e(t)+'</div>').join('')+'</section>').join('')+'</div></section>':'';
    const info=sections.length?'<h2>Informacje praktyczne</h2>'+sections.map(x=>
      '<section class="jp-info"><h3>'+e(x.title)+'</h3>'+x.items.map(t=>'<p>'+rich(t)+'</p>').join('')+'</section>').join(''):'';
    return packing+info;
  }
  const refs=new Map(d.sources.map(v=>[v.url,visible(v)?v.id:null]));
  function render(){
    head.innerHTML=summary();
    tail.innerHTML=details();
    const order=J.s.dayOrder;
    const days=new Map(d.days.map(x=>[x.id,x]));
    const useOrder=Array.isArray(order)&&order.length===days.size&&new Set(order).size===days.size&&order.every(id=>days.has(id));
    for(const root of [itinerary,tail]){
      root.querySelectorAll('a.source').forEach(el=>{
        const n=refs.get(el.getAttribute('href'));
        if(n)el.dataset.jpRef=n;
      });
    }
    itinerary.querySelectorAll('.it-day').forEach((el,i)=>{
      const day=useOrder?days.get(order[i]):d.days[i];
      el.classList.toggle('jp-private',!visible(day));
      const options=[...(day?.planB?[{}]:[]),...(day?.variants||[])];
      el.querySelectorAll('.it-option').forEach((node,j)=>node.classList.toggle('jp-private',!visible(options[j])));
      const activities=J.s.activityOrder?.[day?.id];
      // An activity may have been moved out of a private day.
      if(Array.isArray(activities))el.querySelectorAll('.it-track li').forEach((row,j)=>{
        try{row.classList.toggle('jp-private',!visible(days.get(JSON.parse(activities[j])[0])))}
        catch{row.classList.add('jp-private')}
      });
    });
  }
  J.onRender(render);
  window.addEventListener('beforeprint',render);
})();

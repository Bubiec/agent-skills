(() => {
  'use strict';
  const J=window.J, {e,icon,data:d}=J, root=document.getElementById('overview');
  const fmt=n=>n.toLocaleString('pl-PL',{maximumFractionDigits:2});
  const pln=n=>Number.isFinite(n)?fmt(Math.round(n))+' zł':'Do wyceny';
  const cap=t=>'<span class="jo-cap">'+e(t)+'</span>';
  const move=(page,t)=>'<button data-go="'+page+'">'+e(t)+icon('arrow')+'</button>';
  const statuses={unknown:'Do potwierdzenia',sent:'Czekamy na odpowiedź',quoted:'Mamy wycenę',
    available:'Dostępność potwierdzona',booked:'Zarezerwowano',unavailable:'Brak miejsc',rejected:'Odrzucono',expired:'Oferta wygasła'};
  const status=o=>o.expires&&!['booked','unavailable','rejected'].includes(o.status)&&Date.parse(o.expires+'T23:59:59')<Date.now()?'expired':o.status||'unknown';
  function costs(s){
    const r=J.calculate(), n=s.members.length, goal=d.budgetTarget, ski=!!d.passRates?.length;
    const sub=(k,v)=>'<span class="jo-metric"><small>'+e(k)+'</small><strong>'+e(v)+'</strong></span>';
    const prefix=r.partial?'od ':'';
    function group(active,label){
      const amounts=r.rows.filter((_,i)=>active==null||s.members[i].active===active).map(a=>a.total);
      if(!amounts.length)return '';
      let val='Do wyceny';
      if(amounts.every(Number.isFinite)){
        const low=Math.round(Math.min(...amounts)), high=Math.round(Math.max(...amounts));
        val=prefix+(low!==high?fmt(low)+'–':'')+pln(high);
      }
      return sub(label+(active==null?'':' ('+amounts.length+')'),val+(active!=null&&val!=='Do wyceny'?' / os.':''));
    }
    const over=goal&&r.rows.filter(a=>a.total!=null&&a.total>goal.max).length;
    const target=goal?.currency==='PLN'?'Budżet: '+(goal.min&&goal.min!==goal.max?fmt(goal.min)+'–':'do ')+pln(goal.max)+'/os.'+(over?' · Powyżej limitu: '+over:''):'';
    const note=[target,r.partial?'Bez podatku miejscowego':'',ski?r.unknown?'Brak stawki karnetu':r.passTotal?'W tym karnety: '+pln(r.passTotal):'Bez karnetów':''].filter(Boolean).join(' · ');
    return '<button class="jo-cost" data-go="budget"><span class="jo-totals">'+
      (ski?group(true,'Jeżdżący')+group(false,'Bez nart'):group(null,'Na osobę'))+
      (n>1?sub('Razem · '+n+' os.',(r.total==null?'':prefix)+pln(r.total)):'')+'</span>'+
      '<span class="jo-budget"><span class="'+(over?'jo-over':'')+'">'+e(note)+'</span><b>Podział kosztów '+icon('arrow')+'</b></span></button>';
  }
  function lodging(s,h){
    if(!h)return cap('Nocleg')+'<h2>Wybierz bazę</h2><p>Porównaj układ łóżek, dojazd i cenę całego pobytu dla grupy.</p>'+move('stays','Zobacz noclegi');
    const i=s.hotel, f=J.stayFit(i), o=s.offers[i+':'+s.term]||{}, st=status(o);
    const photo=h.photos?.[0], hasPhoto=typeof photo==='string'&&/^data:image\/(jpe?g|png|webp|avif);base64,[a-z0-9+/=]+$/i.test(photo);
    const note=f.failed.length?'Wyklucza: '+f.failed.join(', '):f.missing.length?'Sprawdź: '+f.missing.join(', '):'';
    const draft=h.draft||h.ask||d.sections.some(v=>v.id==='quote');
    const action=st==='unknown'&&draft?'Przygotuj zapytanie':'Edytuj ofertę';
    const hint=J.isCustom()?'':i===(d.baseHotel??0)?d.cover?.note:'Po zmianie bazy sprawdź dojazdy i miejsca zbiórek w planie dnia.';
    return '<div class="jo-content"><div>'+cap('Wybrana baza')+'<h2>'+e(h.name)+'</h2><span class="muted">'+e([h.town,h.lift].filter(Boolean).join(' · '))+'</span></div>'+
      (hasPhoto?'<button data-stay="photo" data-i="'+i+'" data-j="0" aria-label="Powiększ zdjęcie: '+e(h.name)+'"><img alt="" src="'+photo+'"></button>':'')+'</div>'+
      (d.public?'':'<div class="'+(note?'jo-note':'jo-ready')+'"><b>'+e(statuses[st]||statuses.unknown)+'</b>'+(note?'<br>'+e(note):'')+'</div>')+
      '<div class="jo-buttons">'+(d.public?'':'<button class="primary" data-stay="edit" data-i="'+i+'">'+e(action)+'</button>')+
      '<button data-base>'+icon('map')+'Nocleg i mapa</button></div>'+(hint?'<p>'+J.rich(hint)+'</p>':'');
  }
  function prices(s,h){
    const rows=J.terms().map((t,i)=>{
      const o=s.offers[s.hotel+':'+i]||{}, st=status(o), blocked=['rejected','unavailable','expired'].includes(st);
      const value=blocked?null:o.price??(t.custom?null:h.prices?.[i]);
      return {i,t,value,blocked,reason:blocked?statuses[st]:'Do wyceny',partial:h.includesTax===false&&!o.price,
        desc:o.price?'Oferta':'Cennik'};
    }).sort((a,b)=>a.t.start.localeCompare(b.t.start));
    const known=rows.filter(x=>x.value), same=new Set(known.map(x=>x.partial)).size===1;
    const low=Math.min(...known.map(x=>x.value)),high=Math.max(...known.map(x=>x.value));
    const person=x=>pln(x*s.rate/s.members.length);
    const diff=same&&low<high?'Różnica do '+person(high-low)+'/os. · ':'';
    return cap('Wybierz termin')+'<h2>Nocleg na osobę</h2><div class="jo-table">'+rows.map(x=>{
      const best=same&&x.value===low&&high>low, active=x.i===s.term;
      return '<button class="jo-term'+(best?' jo-best':'')+'" data-term="'+x.i+'" aria-pressed="'+active+'" '+(x.blocked?'disabled':'')+'>'+
        '<span>'+e(x.t.label)+(best?'<small>Najtaniej</small>':'')+'</span>'+
        '<span class="jo-track"><span style="width:'+(x.value?Math.round(x.value/high*100):0)+'%"></span></span>'+
        '<span><strong>'+e(x.value?(x.partial?'od ':'')+person(x.value):x.reason)+'</strong>'+
        (x.value?'<small>'+x.desc+' · '+fmt(x.value)+' € / grupa</small>':'')+'</span></button>';
    }).join('')+'</div><p class="muted">'+diff+e(!same&&known.length?'Różny zakres opłat. ':'')+
      e(h.priceNote||'Stawki za pobyt grupy w EUR. Sprawdź dopłaty.')+'</p>';
  }
  const link=(page,heading,detail)=>'<button data-go="'+page+'">'+icon(page)+'<span>'+cap(heading)+'<strong>'+e(detail)+'</strong></span>'+icon('arrow')+'</button>';
  J.onRender(()=>{
    const s=J.s,h=d.lodgings[s.hotel],people=s.members,n=people.length;
    const tasks=Object.values(d.checklists||{}).flat();
    const done=tasks.filter(x=>s.checked[x]===true).length;
    const unassigned=s.cars?people.filter(m=>!m.car||m.car>s.cars).length:0;
    const party=unassigned?'Bez przydziału auta: '+unassigned:'Udział: '+people.filter(m=>m.confirmed).length+' / '+n;
    const days=d.days.length, stays=d.lodgings.length, compare=h&&J.terms().length>1;
    const plan=cap('Plan podróży')+'<h2>'+e(J.terms()[s.term].label)+'</h2>'+
      '<p>'+J.rich((!h&&d.cover?.note)||d.cover?.subtitle||d.status||'Przejrzyj plan i miejsca spotkań przed wyjazdem.')+'</p>'+
      move(days?'itinerary':'guide',days?'Przejdź do planu':'Informacje praktyczne');
    const card=html=>'<section class="card">'+html+'</section>';
    J.mount('overview',costs(s)+'<div class="jo-grid">'+(stays?card(lodging(s,h)):'')+card(compare?prices(s,h):plan)+'</div><div class="jo-next">'+
      (!d.public?link('people','Skład grupy',party):link('guide','Przed wyjazdem','Informacje praktyczne'))+
      (days&&compare?link('itinerary','Program','Dni podróży: '+days):link('budget','Wydatki','Sprawdź koszty'))+
      (tasks.length?link('packing','Pakowanie','Gotowe: '+done+' / '+tasks.length):link('sources','Weryfikacja','Sprawdź źródła'))+'</div>');
  });
  root.onclick=ev=>{
    if(ev.target.closest('[data-base]')){
      if(!J.visibleHotels().includes(J.s.hotel))J.update(J.stayFiltersDefault());
      J.focusHotel(J.s.hotel);
      if(!matchMedia('(max-width:950px)').matches)J.showHotel(J.s.hotel);
    }
    const row=ev.target.closest('[data-term]');
    if(!row)return;
    J.selectDate(+row.dataset.term);
    root.querySelector('[data-term="'+J.s.term+'"]')?.focus({preventScroll:true});
  };
})();

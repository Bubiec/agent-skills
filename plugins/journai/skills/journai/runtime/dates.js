(() => {
  'use strict';
  const J=window.J, {data:d,e}=J, $=id=>document.getElementById(id);
  const dialog=$('termDialog'), input=$('startDate');
  const short=iso=>iso.slice(8)+'.'+iso.slice(5,7);
  const pretty=iso=>short(iso)+'.'+iso.slice(0,4);
  const full=iso=>new Date(iso).toLocaleDateString('pl-PL',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short',year:'numeric'});
  const length=(Date.parse(d.terms[0].end)-Date.parse(d.terms[0].start))/86400000;
  const compact=t=>t.start===t.end?pretty(t.start):short(t.start)+' – '+short(t.end);
  J.sortedDates=()=>J.terms().map((t,i)=>({...t,i})).sort((a,b)=>a.start.localeCompare(b.start));
  const price=n=>Math.round(n).toLocaleString('pl-PL')+' zł';
  function preview(t,h){
    const s=J.s, offer=s.offers[s.hotel+':'+t.i]||{};
    if(!h)return t.custom?'Własny termin':full(t.start);
    if(offer.status==='unavailable')return 'Brak miejsc';
    if(offer.status==='rejected')return 'Odrzucono';
    if(offer.expires && offer.status!=='booked' && Date.parse(offer.expires+'T23:59:59')<Date.now())return 'Wycena wygasła';
    const value=offer.price??(t.custom?null:h.prices?.[t.i]);
    if(!value)return 'Do wyceny';
    return (J.stayPartial(s.hotel,t.i)?'od ':'')+price(value*s.rate/s.members.length)+' / os.';
  }
  function updateReturn(){
    const t=J.customTerm(input.value), existing=t&&J.terms().some(x=>x.start===t.start);
    const limit=!existing&&(J.s.customStarts?.length||0)>=J.maxCustom;
    $('useDate').disabled=!t||limit;
    $('returnDate').textContent=!t?'Wybierz prawidłową datę.':limit?'Dodano już '+J.maxCustom+' własnych terminów.':
      (length?'Powrót: '+full(t.end):'Wyjazd: '+full(t.start))+(existing?'':' · Ceny do sprawdzenia');
  }
  function open(){
    const h=d.lodgings[J.s.hotel];
    $('dateContext').textContent=h?h.name+' · nocleg na osobę':'Data wyjazdu i powrotu';
    $('termList').innerHTML=J.sortedDates().map(t=>{
      const active=t.i===J.s.term;
      return '<button data-when="'+t.i+'" aria-pressed="'+active+'"><span>'+e(t.label)+(active?J.icon('check'):'')+'</span><small>'+e(preview(t,h))+'</small></button>';
    }).join('');
    input.value=J.terms()[J.s.term].start;
    updateReturn();
    dialog.showModal();
    const current=dialog.querySelector('[aria-pressed=true]');
    current.focus({preventScroll:true});
    const list=$('termList');
    list.scrollTop+=current.getBoundingClientRect().top-list.getBoundingClientRect().top-(list.clientHeight-current.offsetHeight)/2;
  }
  J.bindDates=saveBefore=>{
    // A selected date is a presentation index only. Never reorder the underlying prices.
    J.selectDate=(term,extra)=>{
      if(dialog.open)dialog.close();
      if(term===J.s.term)return;
      if(!saveBefore())return;
      const before=J.calculate(), prev=J.s.term;
      const patch=extra?{term,customStarts:[...(J.s.customStarts||[]),extra]}:{term};
      J.update(patch);
      if(J.s.term!==term)return;
      const after=J.calculate(), t=J.terms()[term], n=J.s.members.length;
      const delta=(after.without-before.without)/n;
      const suffix=after.without==null?' · Do wyceny':
        before.without==null||before.partial!==after.partial?' · '+(after.partial?'od ':'')+price(after.without/n)+'/os.':
        Math.abs(delta)<.005?' · Cena bez zmian':' · '+(delta<0?'−':'+')+price(Math.abs(delta))+'/os.';
      const wasBooked=J.s.offers[J.s.hotel+':'+prev]?.status==='booked';
      J.notify(t.label+(wasBooked?' · Poprzednia rezerwacja pozostaje bez zmian.':suffix));
    };
    $('term').onclick=open;
    $('closeTerms').onclick=()=>dialog.close();
    dialog.onclick=ev=>{
      const pick=ev.target.closest('[data-when]');
      if(pick)J.selectDate(+pick.dataset.when);
      if(ev.target===dialog){
        const r=dialog.getBoundingClientRect();
        if(ev.clientX<r.left||ev.clientY<r.top||ev.clientX>r.right||ev.clientY>r.bottom)dialog.close();
      }
    };
    input.oninput=input.onchange=updateReturn;
    $('otherDate').onsubmit=ev=>{
      ev.preventDefault();updateReturn();
      if($('useDate').disabled)return;
      const all=J.terms(), at=all.findIndex(t=>t.start===input.value);
      if(at>=0)J.selectDate(at);
      else J.selectDate(all.length,input.value);
    };
    for(const [id,step] of [['prevTerm',-1],['nextTerm',1]]){
      J.mount(id,J.icon('down'));
      $(id).onclick=()=>{
        const all=J.sortedDates(), t=all[all.findIndex(x=>x.i===J.s.term)+step];
        if(t)J.selectDate(t.i);
        if($(id).disabled)$('term').focus({preventScroll:true});
      };
    }
    J.mount('closeTerms',J.icon('close'));
  };
  J.renderDates=(t,h)=>{
    const all=J.sortedDates(), at=all.findIndex(x=>x.i===J.s.term);
    for(const [id,k,label] of [['prevTerm',at-1,'Poprzedni termin'],['nextTerm',at+1,'Następny termin']]){
      const b=$(id), option=all[k];
      b.hidden=all.length===1;
      b.disabled=!option;
      b.title=option?label+': '+option.label+' · '+preview(option,h):label;
    }
    const b=$('term');
    b.title='Zmień termin · '+t.label;
    b.setAttribute('aria-label',b.title);
    J.mount('term',J.icon('calendar')+'<span><b>'+e(t.label)+'</b><i>'+e(compact(t))+'</i></span>'+J.icon('down'));
    const note=$('dateNote'), canQuote=h&&!d.public&&J.s.page!=='offers'&&!J.stayEUR(J.s.hotel)&&!J.stayFit(J.s.hotel).failed.length;
    note.hidden=!t.custom&&!canQuote;
    const hint=t.custom?'Własny termin. Sprawdź rozkłady i ceny.'+(d.passRates?.length?' Brak taryfy karnetów.':''):'Brak wyceny na ten termin.';
    J.mount('dateNote',note.hidden?'':'<span>'+hint+'</span>'+(canQuote?'<button data-stay="price" data-i="'+J.s.hotel+'">Wpisz cenę noclegu</button>':''));
  };
})();

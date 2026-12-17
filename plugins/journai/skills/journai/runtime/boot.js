(() => {
  const J=window.J, d=J.data, e=J.e, icon=J.icon, $=id=>document.getElementById(id);
  const pages={overview:'Przegląd',stays:'Noclegi i mapa',itinerary:'Plan dnia',budget:'Budżet',people:'Uczestnicy',offers:'Oferty',guide:'W drodze',packing:'Pakowanie',sources:'Źródła'};
  const hasHotels=!!d.lodgings.length;
  const show={stays:hasHotels,offers:hasHotels&&!d.public,people:!d.public,itinerary:!!d.days.length,
    packing:!!Object.keys(d.checklists||{}).length||d.sections.some(x=>x.id==='packing'||x.group==='Pakowanie')};
  const pageId=k=>k==='stays'?'lodging':k;
  const set=(id,txt)=>$(id).textContent=txt;
  const commit=p=>J.update(p);
  const choices=(id,options)=>J.mount(id,options.map(([k,v])=>'<option value="'+e(k)+'">'+e(v)+'</option>').join(''));
  const money=n=>Number.isFinite(n)?Math.round(n).toLocaleString('pl-PL')+' zł':'Do wyceny';
  const theme=matchMedia('(prefers-color-scheme: dark)');
  const mobile=matchMedia('(max-width:700px)');
  const updateTheme=()=>document.documentElement.dataset.theme=J.s.theme==='auto'?(theme.matches?'dark':'light'):J.s.theme;
  theme.addEventListener?.('change',updateTheme);
  document.title=d.title+' · JournAI';
  set('region',d.cover?.region||'JournAI / Przewodnik');
  set('headline',d.cover?.headline||d.title);
  if(/^data:image\/(jpeg|webp|png|avif);base64,[a-zA-Z0-9+/=]+$/.test(d.hero))
    $('banner').style.backgroundImage='linear-gradient(90deg,rgba(8,30,39,.91),rgba(8,30,39,.46) 48%,rgba(8,30,39,.08)),url('+d.hero+')';
  function saveBefore(){
    return !J.hasBudgetDrafts?.() || confirm('Masz niezapisane zmiany kosztów lub uczestników. Zapisać je i kontynuować?')&&J.saveBudgetDrafts();
  }
  J.bindDates(saveBefore);
  $('cars').onchange=ev=>{const cars=+ev.target.value;if(saveBefore())commit({cars});else ev.target.value=J.s.cars};
  const entries=Object.entries(pages).filter(([k])=>show[k]!==false);
  const short={overview:'Start',stays:'Noclegi',itinerary:'Plan',people:'Grupa',guide:'Porady'};
  const nav=(extra=false)=>entries.map(([k,v],i)=>
    '<button data-page="'+k+'" aria-controls="'+pageId(k)+'"'+(!extra&&i>3?' class="secondary"':'')+'>'+icon(k)+
    '<span class="full">'+e(v)+'</span>'+(!extra?'<span class="brief">'+e(short[k]||v)+'</span>':'')+'</button>').join('');
  J.mount('menu',nav()+'<button id="openMore" aria-haspopup="dialog">'+icon('more')+'<span>Więcej</span></button>');
  J.mount('extraMenu',nav(true));
  J.mount('closeMore',icon('close'));
  $('openMore').onclick=()=>$('more').showModal();
  $('closeMore').onclick=()=>$('more').close();
  mobile.addEventListener?.('change',()=>{if(!mobile.matches)$('more').close()});
  J.go=page=>{
    if(!Object.hasOwn(pages,page)||show[page]===false)return;
    $('more').close();
    commit({page,mobileMap:false});
    if(page==='overview')window.scrollTo(0,0);
    else $('heading').scrollIntoView({block:'start'});
    $('heading').focus({preventScroll:true});
  };
  document.addEventListener('click',ev=>{
    const v=ev.target.closest('button[data-page],button[data-go]');
    if(v)J.go(v.dataset.go||v.dataset.page);
  });
  J.focusHotel=i=>{
    commit({page:'stays',focus:i,mobileMap:true});
    if(matchMedia('(max-width:950px)').matches)$('map').scrollIntoView({block:'start'});
  };
  J.showHotel=i=>{
    const filters=J.visibleHotels().includes(i)?{}:J.stayFiltersDefault();
    commit({...filters,page:'stays',focus:i,mobileMap:false});
    const card=$('stay-'+i);
    if(card){card.scrollIntoView({block:'start'});card.tabIndex=-1;card.focus({preventScroll:true})}
  };
  $('selected').onclick=()=>hasHotels&&J.s.hotel>=0?J.showHotel(J.s.hotel):J.go(hasHotels?'stays':d.days.length?'itinerary':'guide');
  $('showMap').onclick=()=>commit({mobileMap:true});
  $('showList').onclick=()=>commit({mobileMap:false});
  $('theme').onclick=()=>commit({theme:({auto:'dark',dark:'light',light:'auto'})[J.s.theme]});
  $('manage').onclick=()=>{if(saveBefore())$('files').showModal()};
  $('groupFile').hidden=!!d.public;
  $('importFile').onchange=ev=>{J.loadJSON(ev.target.files[0]);ev.target.value=''};
  const actions={ownerFile:()=>J.saveHTML(false),groupFile:()=>J.saveHTML(true),jsonFile:J.saveJSON,resetFile:J.reset,undoFile:J.undo,
    redoFile:J.redo,printFile:()=>window.print(),readFile:()=>$('importFile').click(),cancelFile:()=>{}};
  for(const [id,fn] of Object.entries(actions))$(id).onclick=()=>{$('files').close();fn()};
  for(const [id,key] of Object.entries({ownerFile:'save',groupFile:'people',jsonFile:'save',printFile:'print',resetFile:'reset',
    undoFile:'undo',redoFile:'redo',readFile:'share',manage:'share',showList:'overview',showMap:'map'})){
    J.mount(id,icon(key)+'<span>'+e($(id).textContent)+'</span>');
  }
  set('fileNote','Wersja '+d.version+' · '+(d.public?'Kopia grupowa. Wczytaj ustawienia tej samej wersji i roli.':
    'Wczytaj ustawienia z eksportu JSON tej podróży. Z poprzedniej wersji można przenieść zgodne ustawienia organizatora. Kopia grupowa pomija prywatne oferty. Wydruk pokazuje wybrane kwoty. Sprawdź treści przed udostępnieniem.'));
  if(window.ResizeObserver)new ResizeObserver(([entry])=>{
    document.documentElement.style.setProperty('--at',Math.ceil(entry.target.offsetHeight)+14+'px');
  }).observe(document.querySelector('.toolbar'));
  J.onRender(()=>{
    const s=J.s, page=Object.hasOwn(pages,s.page)&&show[s.page]!==false?s.page:'overview', t=J.terms()[s.term];
    updateTheme();
    const label=({dark:'Ciemny',light:'Jasny',auto:'Auto'})[s.theme];
    J.mount('theme',icon('theme')+'<span>'+label+'</span>');
    $('theme').setAttribute('aria-label','Zmień motyw · '+label);
    set('saved',J.saved?'Zapisano lokalnie':'v'+d.version+' · '+(d.public?'Grupa':'Organizator'));
    const nights=(Date.parse(t.end)-Date.parse(t.start))/86400000;
    const h=d.lodgings[s.hotel],r=J.calculate(),o=s.offers[s.hotel+':'+s.term];
    const expired=o?.expires&&o.status!=='booked'&&Date.parse(o.expires+'T23:59:59')<Date.now();
    const caption=d.demo||d.public?d.status:expired?'Oferta wygasła':o?.status==='booked'?'Zarezerwowano':o?.status==='available'?'Dostępność potwierdzona':t.custom?'Własny termin':d.status;
    J.mount('subtitle',[['calendar',t.label],['stays',nights?nights+(nights===1?' noc':nights%10>=2&&nights%10<=4&&!(nights%100>=12&&nights%100<=14)?' noce':' nocy'):''],['people',s.members.length+' os.'],['car',s.cars?'Auta: '+s.cars:'']].filter(v=>v[1]).map(([k,v])=>'<span>'+icon(k)+e(v)+'</span>').join('')+(caption?'<span class="banner-status">'+e(caption)+'</span>':''));
    J.renderDates(t,h);
    $('carlabel').hidden=!(s.cars||d.calculator?.cars);
    const count=Math.min(100,Math.max(s.cars,s.members.length));
    if($('cars').options.length!==count)choices('cars',Array.from({length:count},(_,i)=>[i+1,i+1]));
    $('cars').value=s.cars;
    J.mount('selected',icon('pin')+'<span><strong>'+e(h?.name||(hasHotels?'Wybierz nocleg':d.title))+'</strong><small>'+e(h?h.lift||h.town||'':t.label)+'</small></span>');
    const base=Number.isFinite(r.without)?r.without/s.members.length:null;
    const price=money(base), prefix=r.partial?'od ':'';
    J.mount('price','<strong>'+prefix+price+(base!=null?' / os.':'')+'</strong><small>Średnio'+(d.passRates?.length?' bez karnetów':' za wyjazd')+'</small>');
    $('price').title='Średnia na osobę. Grupa z wybranymi dodatkami: '+money(r.total)+'. Zobacz podział w budżecie.';
    for(const k of Object.keys(pages)){
      const node=$(pageId(k));node.hidden=k!==page;node.toggleAttribute('data-omit',show[k]===false);
    }
    for(const b of document.querySelectorAll('#menu [data-page],#extraMenu [data-page]')){
      if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    }
    $('openMore').classList.toggle('is-active',entries.findIndex(([k])=>k===page)>3);
    $('passControls').hidden=page!=='overview'||!!t.custom||!d.passRates?.length||!s.members.some(m=>m.active);
    J.mount('passSummary',icon('pass')+'<span>'+(r.passTotal===0?'Bez karnetów · dobierz dla każdego':('Karnety · dopłata grupy: '+money(r.passTotal)+' · zmień'))+'</span>'+icon('down'));
    $('starter').hidden=page!=='overview'||!d.demo||d.public===true;
    $('lodging').classList.toggle('map-mode',!!s.mobileMap);
    $('showList').setAttribute('aria-pressed',String(!s.mobileMap));
    $('showMap').setAttribute('aria-pressed',String(!!s.mobileMap));
    J.mount('heading','<h2>'+e(pages[page])+'</h2><small>'+e(t.label)+'</small>');
  });
  J.restore();J.render();
})();

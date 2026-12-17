/* Lodgings are always referenced by their stable array index, never by display rank. */
(() => {
  'use strict';
  const J = window.J, e = J.e, d = J.data, hotels = d.lodgings || [];
  const statuses = {unknown:'Do sprawdzenia', sent:'Wysłano zapytanie', quoted:'Otrzymano wycenę',
    available:'Potwierdzono dostępność', booked:'Zarezerwowany', unavailable:'Brak miejsc', rejected:'Odrzucony'};
  const labels = {...statuses,expired:'Oferta wygasła'};
  const key = i => i + ':' + J.s.term;
  const offer = i => J.s.offers?.[key(i)] || {};
  const fmt = n => Number(n).toLocaleString('pl-PL', {maximumFractionDigits:2});
  const party = () => J.s.members?.length || d.people || 1;
  const amount = i => {
    const value = J.stayEUR(i);
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  const per = i => amount(i) ? Math.round(amount(i) * J.s.rate / party()) : null;
  const prefix = i=>J.stayPartial(i)?'od ':'';
  const person = i => per(i) == null ? 'Bez wyceny' : prefix(i)+fmt(per(i)) + ' zł/os.';
  const group = i => amount(i) ? prefix(i)+fmt(amount(i)) + ' € / grupa' : '-';
  const term = () => J.terms()[J.s.term];
  const photoList = i => (hotels[i].photos || []).filter(u => typeof u === 'string' && /^data:image\/(jpe?g|png|webp|avif);base64,/i.test(u));
  const options = (values, active) => Object.entries(values).map(([v,label]) =>
    '<option value="'+e(v)+'"'+(String(active)===v?' selected':'')+'>'+e(label)+'</option>').join('');
  const button = (cmd, i, title, extra='') => '<button type="button" class="btn" data-stay="'+cmd+'" data-i="'+i+'" '+extra+'>'+e(title)+'</button>';
  const checked = (i,values=offer(i)) => ({...hotels[i].verified, ...Object.fromEntries(Object.entries(values).filter(([,v])=>v!=null && v!==''))});
  const expired = x => x.expires && !['booked','rejected','unavailable'].includes(x.status) && Date.parse(x.expires+'T23:59:59')<Date.now();
  const status = x => expired(x)?'expired':Object.hasOwn(statuses,x.status)?x.status:'unknown';
  const badge = x => '<span class="tag st-status" data-status="'+status(x)+'">'+labels[status(x)]+'</span>';
  const field = (x,k,unit='') => x[k] == null ? '-' : e(x[k])+unit;

  // Unknown is never a pass. Scores cover only measured/submitted criteria.
  J.stayFit = (i,override) => {
    const failed=[], missing=[], x=checked(i,override), c=d.constraints || {};
    const test=(label,value,ok) => {if(value==null) missing.push(label); else if(!ok) failed.push(label)};
    const measured=(key,label,ok)=>test(label,Number.isFinite(x[key])&&x[key]>=0?x[key]:null,ok);
    if(expired(x)) failed.push('wycena po terminie');
    else if(['unavailable','rejected'].includes(x.status)) failed.push(statuses[x.status]);
    else if(!['available','booked'].includes(x.status)) missing.push('dostępność');
    measured('beds','łóżka w pokojach',x.beds>=party());
    if(J.s.cars>0) measured('parking','parking',x.parking>=J.s.cars);
    if(c.maxWalk>0) measured('walk','dojście',x.walk<=c.maxWalk);
    if(c.noSofa) test('bez salonu',x.noSofa,x.noSofa===true);
    if(c.singles) test('osobne łóżka',x.singles,x.singles===true);
    const price=amount(i);
    if(!price && !failed.length)missing.push('cena pobytu');
    const prices=hotels.map((_,k)=>expired(offer(k))||['rejected','unavailable'].includes(offer(k).status)?null:amount(k)).filter(Boolean);
    const scale=[[25,price && Math.min(...prices)/price],[20,x.walk==null||!c.maxWalk?null:1-x.walk/c.maxWalk],
      [15,x.standard==null?null:x.standard/5],[15,x.beds==null?null:x.beds/party()],
      [10,x.review==null?null:x.review/10],[5,x.parking==null||!J.s.cars?null:x.parking/J.s.cars],
      [5,x.comfort==null?null:x.comfort/5],[5,x.flex==null?null:x.flex/5]];
    let seen=0,total=0;
    for(const [w,v] of scale) if(Number.isFinite(v)){seen+=w;total+=w*Math.max(0,Math.min(v,1))}
    return {failed,missing,coverage:seen,score:failed.length||!seen?null:Math.round(total*100/seen)};
  };
  const summary = i => {
    const f=J.stayFit(i);
    if(f.failed.length) return '<span class="st-bad">Wyklucza: '+e(f.failed.join(', '))+'</span>';
    return (f.missing.length?'<b>Sprawdź:</b> '+e(f.missing.join(', ')):'Spełnia wymagania grupy')+
      (!f.missing.length && f.score!=null && f.coverage>=60?' · dopasowanie '+f.score+'/100 (dane: '+f.coverage+'%)':'');
  };
  const compareIds = () => [...new Set((J.s.compare || []).filter(i=>Number.isInteger(i)&&hotels[i]))].slice(0,4);
  const fold = value => String(value||'').toLocaleLowerCase('pl').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const index = hotels.map(h=>fold([h.name,h.town,h.address,h.lift].join(' ')));
  J.stayFiltersDefault=()=>({townFilter:'',fitFilter:'all',stayStatus:'',stayPrice:'',stayOrder:'',staySearch:''});
  J.visibleHotels = () => {
    const s=J.s;
    const words=fold(s.staySearch).split(' ').filter(Boolean);
    const ids=hotels.map((h,i)=>i).filter(i=>{
      if(s.townFilter && hotels[i].town!==s.townFilter) return false;
      if(words.some(word=>!index[i].includes(word)))return false;
      if(!d.public && s.stayStatus && status(checked(i))!==s.stayStatus)return false;
      if(s.stayPrice==='priced' && !amount(i))return false;
      if(s.stayPrice==='quote' && (!amount(i)||!offer(i).price))return false;
      if(s.stayPrice==='missing' && amount(i))return false;
      if(!s.fitFilter || s.fitFilter==='all')return true;
      const f=J.stayFit(i);
      if(s.fitFilter==='possible') return !f.failed.length;
      if(s.fitFilter==='verified') return !f.failed.length && !f.missing.length;
      if(s.fitFilter==='failed') return !!f.failed.length;
      if(s.fitFilter==='price') return !!amount(i) && !f.failed.length;
      return true;
    });
    if(s.stayOrder==='price') ids.sort((a,b)=>(amount(a)??Infinity)-(amount(b)??Infinity));
    if(s.stayOrder==='walk') ids.sort((a,b)=>(checked(a).walk??Infinity)-(checked(b).walk??Infinity));
    if(s.stayOrder==='name') ids.sort((a,b)=>hotels[a].name.localeCompare(hotels[b].name,'pl'));
    return ids;
  };

  function card(i) {
    const h=hotels[i], x=checked(i), chosen=J.s.hotel===i, compared=compareIds().includes(i);
    const bad=J.stayFit(i).failed.length>0, pics=photoList(i);
    const query=[h.name,h.town].filter(Boolean).join(', ');
    const search=new URL('https://www.google.com/search');
    const t=term();
    search.searchParams.set('q',query+' '+t.start+' '+t.end+' '+party()+' adults');
    const link=new URL(/^https:\/\/(www\.)?booking\.com\//.test(h.booking)?h.booking:'https://www.booking.com/searchresults.pl.html');
    if(link.pathname.includes('searchresults')) link.searchParams.set('ss',query);
    for(const [k,v] of Object.entries({checkin:t.start,checkout:t.end,group_adults:party(),group_children:0,no_rooms:h.units,selected_currency:'PLN'}))
      if(v)link.searchParams.set(k,v);
    const source=d.sources?.find(v=>v.id===(h.priceSources?.[J.s.term]||h.source));
    const gallery=pics.slice(0,2).map((u,j)=>'<button type="button" data-stay="photo" data-i="'+i+'" data-j="'+j+'" aria-label="Powiększ zdjęcie '+(j+1)+' z '+pics.length+' · '+e(h.name)+'"><img loading="lazy" src="'+e(u)+'" alt="'+e(h.name)+' · '+(j+1)+'">'+(j===0?'<span>1 / '+pics.length+'</span>':'')+'</button>').join('');
    const price=amount(i), blocked=['rejected','unavailable','expired'].includes(status(x));
    const details=price?(x.price?'Własna wycena · z opłatami':e(h.priceNote||'Cennik · sprawdź dopłaty')):
      blocked?'Poza kalkulacją dla tego terminu':'Brak stawki grupowej na ten termin';
    const walk=x.walk!=null?'Dojście: '+field(x,'walk',' m'):h.lift?e(h.lift):'';
    const info=[walk,J.s.cars?'Parking: '+field(x,'parking'):'','Łóżka: '+field(x,'beds')].filter(Boolean);
    const web=d.demo?'':'<div class="st-links">'+J.link(search.href,'Google ↗')+
      J.link(link.href,link.pathname.includes('searchresults')?'Booking · szukaj ↗':'Booking ↗')+
      (source?J.link(source.url,'Źródło ↗'):'')+'</div>';
    return '<section class="card st-card" id="stay-'+i+'" aria-labelledby="st-name-'+i+'" data-stay-card="'+i+'" data-chosen="'+(chosen&&!bad)+'">'+
      '<div class="st-line"><span class="st-town"><span>'+(i+1)+'</span>'+e(h.town||'Nocleg')+'</span>'+badge(x)+'</div>'+
      '<h3 id="st-name-'+i+'">'+e(h.name)+'</h3>'+
      (gallery?'<div class="st-gallery">'+gallery+'</div>':'')+
      '<div class="st-line st-rate"><strong>'+person(i)+'</strong><span>'+(price?group(i):'')+'</span></div>'+
      '<div class="muted">'+details+'</div>'+
      '<ul class="st-meta">'+info.map(t=>'<li>'+t+'</li>').join('')+'</ul>'+
      '<div class="st-hint">'+summary(i)+'</div><div class="st-buttons">'+
      button('choose',i,chosen&&!bad?(price?'W budżecie':'Wybrano'):'Wybierz',bad?'disabled':'aria-pressed="'+chosen+'"')+
      button('compare',i,compared?'Porównuję · '+compareIds().length+'/4':'Porównaj',!compared&&compareIds().length>=4?'disabled title="Usuń jeden z czterech obiektów"':'aria-pressed="'+compared+'"')+
      (Number.isFinite(h.lat)&&Number.isFinite(h.lon)?button('map',i,'Na mapie'):'')+
      (d.public?'':button('edit',i,offer(i).price?'Edytuj ofertę':'Zapytaj / oferta'))+'</div>'+
      (compared && compareIds().length>1 ? button('jump',i,'Zobacz porównanie ↑'):'')+
      web+
      '<details><summary>Adres i standard</summary>'+(h.address?'<p>'+e(h.address)+'</p>':'')+
      (h.description?'<p>'+J.rich(h.description)+'</p>':'')+(h.fit?'<p>'+e(h.fit)+'</p>':'')+
      (h.images?.[0]?J.link(h.images[0],'Zdjęcia · źródło'):'')+
      (d.demo?'':'<p class="muted">Sprawdź na stronie obiektu termin, liczbę osób i układ pokoi. Link do wyszukiwania nie potwierdza dostępności.</p>')+'</details></section>';
  }

  function comparison(ids){
    if(!ids.length)return '';
    const cells = fn => ids.map(i=>'<td>'+fn(i,checked(i),hotels[i])+'</td>').join('');
    const prices=ids.filter(i=>!J.stayFit(i).failed.length).map(amount).filter(Boolean);
    const comparable=new Set(ids.filter(i=>amount(i)&&!J.stayFit(i).failed.length).map(i=>J.stayPartial(i))).size===1;
    const best=comparable?Math.min(...prices):null;
    const source=i=>!amount(i)?'-':offer(i).price?'Wycena z opłatami':e(hotels[i].priceNote||'Cennik');
    const remove=i=>button('remove',i,'Usuń','aria-label="Usuń '+e(hotels[i].name)+' z porównania"');
    const rows=[
      ['Osoba',i=>prices.length>1 && amount(i)===best&&!J.stayFit(i).failed.length?'<strong>'+person(i)+'</strong>':person(i)],
      ['Grupa',group],['Status',(_,x)=>badge(x)],
      ['Dojście pieszo',(_,x)=>field(x,'walk',' m')],['Lokalizacja',(_,x,h)=>e(h.lift||h.address||'-')],
      ['Łóżka',(_,x)=>field(x,'beds')],['Sypialnie',(_,x)=>field(x,'rooms')],['Łazienki',(_,x)=>field(x,'baths')],
      ['Miejsca dla aut',(_,x)=>field(x,'parking')],['Wymagania',summary],['Podstawa ceny',source]];
    if(!d.public && ids.some(i=>offer(i).terms))rows.push(['Warunki',(_,x)=>field(x,'terms')]);
    const table='<div tabindex="0" role="region" aria-label="Porównanie noclegów" class="st-table"><table><thead><tr><th scope="col">Obiekt</th>'+
      ids.map(i=>'<th scope="col">'+e(hotels[i].name)+remove(i)+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(([label,fn])=>'<tr><th scope="row">'+label+'</th>'+cells(fn)+'</tr>').join('')+
      '</tbody></table></div>';
    const mobile=ids.map(i=>'<div class="st-mobile"><div class="st-line"><h4>'+e(hotels[i].name)+'</h4>'+remove(i)+'</div>'+
      '<div class="st-line st-rate"><strong>'+person(i)+'</strong><span>'+group(i)+'</span></div>'+
      '<p>'+badge(checked(i))+'</p><p>'+summary(i)+'</p><details><summary>Parametry i warunki</summary><dl>'+
      rows.slice(3).filter(([k])=>k!=='Wymagania').map(([label,fn])=>'<dt>'+label+'</dt><dd>'+fn(i,checked(i),hotels[i])+'</dd>').join('')+'</dl></details></div>').join('');
    return '<section class="card st-compare" tabindex="-1" aria-label="Porównanie wybranych noclegów"><div class="st-line"><b>Porównanie · '+ids.length+'/4</b> '+button('clear',0,'Wyczyść')+'</div>'+
      (ids.length===1?'<p>'+e(hotels[ids[0]].name)+' · dodaj kolejny nocleg.</p>':table+mobile+
      '<p class="muted">Cennik może nie uwzględniać dopłat. Kreska oznacza brak danych. Porównanie zachowuje wybrane obiekty niezależnie od filtrów.</p>')+'</section>';
  }

  function modal(label){
    const box=document.createElement('dialog');
    box.className='st-dialog';box.setAttribute('aria-label',label);
    box.onclose=()=>box.remove();document.body.append(box);return box;
  }
  function showPhoto(i,j){
    const pics=photoList(i),box=modal(hotels[i].name);
    box.innerHTML='<h3>'+e(hotels[i].name)+'</h3><img class="st-big" alt="'+e(hotels[i].name)+'"><div class="st-line"><button class="btn" aria-label="Poprzednie zdjęcie">←</button><span aria-live="polite"></span><button class="btn" aria-label="Następne zdjęcie">→</button><button class="btn">Zamknij</button></div>';
    const [prev,next,exit]=box.querySelectorAll('button');
    function show(k){
      j=(k+pics.length)%pics.length;
      box.querySelector('img').src=pics[j];box.querySelector('span').textContent=(j+1)+' / '+pics.length;
    }
    prev.hidden=next.hidden=pics.length<2;
    prev.onclick=()=>show(j-1);next.onclick=()=>show(j+1);exit.onclick=()=>box.close();
    box.onkeydown=ev=>{if(ev.key==='ArrowLeft')prev.click(); if(ev.key==='ArrowRight')next.click()};
    const img=box.querySelector('img');
    let start;
    img.ontouchstart=ev=>{start=ev.touches.length===1?ev.touches[0]:null};
    img.ontouchend=ev=>{
      if(!start || ev.touches.length)return;
      const end=ev.changedTouches[0], dx=end.clientX-start.clientX;
      if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(end.clientY-start.clientY))show(j+(dx<0?1:-1));
      start=null;
    };
    show(j);box.showModal();
  }
  const numbers={price:'Grupa z opłatami (€)',deposit:'Zaliczka w cenie (€)',beds:'Łóżka w pokojach',parking:'Miejsca dla aut',walk:'Dojście (m)',rooms:'Sypialnie',baths:'Łazienki',standard:'Standard / 5',review:'Opinie / 10',comfort:'Udogodnienia / 5',flex:'Warunki / 5'};
  function edit(i,period=J.s.term,quick=false){
    const t=J.terms()[period], slot=i+':'+period;
    const h=hotels[i], x=J.s.offers[slot]||{}, box=modal(h.name);
    const base=d.sections?.find(v=>v.id==='quote')?.items||[];
    const date=v=>v?String(v).split('-').reverse().join('/'):'-';
    const draft=(h.draft||[base[0],h.ask,...base.slice(1)].filter(Boolean).join('\n\n'))
      .replaceAll('{start}',date(t.start)).replaceAll('{end}',date(t.end));
    const address=/^[\w.+-]+@[a-z\d.-]+\.[a-z]+$/i.test(h.email)?h.email:'';
    const mail=address?'mailto:'+address+'?subject='+encodeURIComponent(h.name+' · '+date(t.start)+' – '+date(t.end))+'&body='+encodeURIComponent(draft):'';
    const choice=(name,label)=>'<label>'+label+'<select name="'+name+'">'+options({'':'Brak danych',true:'Tak',false:'Nie'},x[name]??'')+'</select></label>';
    box.innerHTML='<div class="st-line"><h3>'+e(h.name)+' · '+e(t.label)+'</h3><button class="btn" type="button">Zamknij</button></div>'+
      (draft?'<details open><summary>Zapytanie · szkic, nic nie wysłano</summary><p class="muted">Przed wysłaniem sprawdź terminy i liczbę osób w szkicu.</p><textarea readonly rows="5">'+e(draft)+'</textarea>'+
        '<div class="st-buttons">'+(mail?'<a href="'+e(mail)+'">Otwórz pocztę · '+e(address)+'</a>':'')+'<button class="btn" type="button">Kopiuj tekst</button></div></details>':'')+
      '<h3>Odpowiedź · '+e(t.label)+'</h3><p class="muted">Podaj cenę za cały pobyt grupy, z parkingiem i podatkiem, bez kaucji zwrotnej. Pozostaw puste pola, jeśli nie masz danych. Brak własnej wyceny przywraca cennik, o ile istnieje.</p>'+
      '<form><div class="st-fields"><label>Stan<select name="status">'+options(statuses,x.status||'unknown')+'</select></label>'+
      Object.entries(numbers).map(([k,label])=>'<label>'+label+'<input type="number" min="'+(k==='price'?'0.01':'0')+'" step="'+(['price','deposit','review','comfort','standard','flex'].includes(k)?'0.01':'1')+'" max="'+({review:10,comfort:5,standard:5,flex:5}[k]||99999999)+'" name="'+k+'" value="'+e(x[k]??'')+'"></label>').join('')+
      choice('noSofa','Nikt nie śpi w salonie')+choice('singles','Oddzielne łóżka')+
      '<label>Sprawdzono<input type="date" name="checked" value="'+e(x.checked||'')+'"></label><label>Ważna do<input type="date" name="expires" value="'+e(x.expires||'')+'"></label></div>'+
      '<label>Źródło, warunki anulacji, notatki<textarea name="terms" rows="3" maxlength="3000" placeholder="Bez danych osobowych i kodów rezerwacji">'+e(x.terms||'')+'</textarea></label><p role="alert"></p><button class="btn">Zapisz odpowiedź</button></form>';
    const form=box.querySelector('form');
    if(quick){
      const draftBox=box.querySelector('details');
      if(draftBox)draftBox.open=false;
      const first=form.querySelector('.st-fields'), more=document.createElement('details');
      more.innerHTML='<summary>Pozostałe warunki oferty</summary><div class="st-fields"></div>';
      more.lastChild.append(...Array.from(first.children).slice(2));
      first.after(more);
      more.append(form.querySelector('textarea').closest('label'));
      form.addEventListener('invalid',()=>{more.open=true},true);
      form.querySelector('button').textContent='Zapisz cenę';
      form.elements.price.required=true;
      form.elements.price.autofocus=true;
    }
    const snapshot=()=>JSON.stringify([...new FormData(form)]);
    const initial=snapshot();
    const canClose=()=>snapshot()===initial||confirm('Porzucić niezapisane zmiany oferty?');
    const guard=event=>{if(snapshot()!==initial){event.preventDefault();event.returnValue=true}};
    form.addEventListener('input',()=>window.addEventListener('beforeunload',guard),{once:true});
    box.addEventListener('close',()=>window.removeEventListener('beforeunload',guard));
    box.oncancel=ev=>{if(!canClose())ev.preventDefault()};
    box.querySelector('button').onclick=()=>{if(canClose())box.close()};
    const copy=box.querySelector('details button');
    if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(draft);copy.textContent='Skopiowano'}catch{box.querySelector('textarea').select();copy.textContent='Zaznaczono · skopiuj ręcznie'}};
    form.onsubmit=ev=>{
      ev.preventDefault(); const f=Object.fromEntries(new FormData(ev.target));
      for(const field of Object.keys(numbers))f[field]=f[field]===''?null:Number(f[field]);
      for(const field of ['singles','noSofa'])f[field]=f[field]===''?null:f[field]==='true';
      if((f.expires&&f.checked&&f.expires<f.checked)||(f.deposit&&f.price&&f.deposit>f.price)){
        box.querySelector('[role=alert]').textContent='Sprawdź daty i wysokość zaliczki.';return;
      }
      const nights=Math.max(1,(Date.parse(t.end)-Date.parse(t.start))/86400000||1);
      const reference=hotels.map((h,k)=>J.s.offers[k+':'+period]?.price??(t.custom?null:h.prices?.[period])).filter(Boolean).sort((a,b)=>a-b);
      const median=reference[Math.floor(reference.length/2)];
      const error=box.querySelector('[role=alert]');
      if(f.price!=null && f.price < party()*nights){
        error.textContent='Za niska cena. Wpisz sumę za wszystkich gości i wszystkie noce.';return;
      }
      if(f.price!=null && median && f.price<median/4 && error.dataset.confirm!==String(f.price)){
        error.dataset.confirm=String(f.price);
        error.textContent='Kwota wyjątkowo niska. Sprawdź, czy dotyczy całej grupy, i naciśnij Zapisz ponownie, aby potwierdzić.';return;
      }
      const offers={...J.s.offers,[slot]:{...x,...f}};
      const patch={offers};
      if(J.s.hotel===i&&J.s.term===period){
        if(J.stayFit(i,f).failed.length)patch.hotel=-1;
      }
      if(!J.validate({...J.s,...patch})){
        error.textContent='Sprawdź dane. Zmiany nie zostały zapisane.';return;
      }
      box.close();J.update(patch);
      J.notify(patch.hotel===-1?'Obiekt nie spełnia wymagań. Wybierz inny nocleg do budżetu.':'Zaktualizowano ofertę · '+t.label);
    };
    box.showModal();
  }

  function offersGrid(){
    const dates=J.sortedDates();
    const total=dates.length*hotels.length;
    let priced=0, confirmed=0, waiting=0;
    const current=i=>i===J.s.term?' class="st-current"':'';
    const cols=dates.map(t=>'<th scope="col"'+current(t.i)+'><button data-date-col="'+t.i+'" aria-pressed="'+(t.i===J.s.term)+'" title="Wybierz ten termin">'+e(t.label)+'</button></th>').join('');
    const rows=hotels.map((h,i)=>{
      const cells=dates.map(t=>{
        const x=J.s.offers[i+':'+t.i]||{}, st=status(x);
        const blocked=['expired','unavailable','rejected'].includes(st);
        const value=blocked?null:x.price??(t.custom?null:h.prices?.[t.i]);
        const partial=value&&J.stayPartial(i,t.i);
        if(value)priced++;
        if(st==='sent')waiting++;
        if(st==='available'||st==='booked')confirmed++;
        const name=({available:'Dostępny',booked:'Rezerwacja',sent:'Wysłano',rejected:'Odrzucony',expired:'Wygasła',unavailable:'Brak miejsc'})[st]||
          (x.price?'Wycena':value?'Cennik':'Brak ceny');
        const text=value?(partial?'od ':'')+fmt(value)+' €':blocked?'Szczegóły':'Zapytaj';
        return '<td'+current(t.i)+'><button data-stay="edit" data-i="'+i+'" data-period="'+t.i+'" data-state="'+st+'" '+
          'aria-label="'+e([h.name,t.label,name,text].join(' · '))+'"><span>'+e(t.label)+'</span><b>'+e(text)+'</b><small>'+e(name)+'</small></button></td>';
      }).join('');
      return '<tr><th scope="row"><button data-open-stay="'+i+'">'+e(h.name)+'</button><small>'+e(h.town)+'</small></th>'+cells+'</tr>';
    }).join('');
    const stat=(label,n)=>'<div><b>'+n+' / '+total+'</b><small>'+label+'</small></div>';
    return '<section class="card st-board"><h2>Ceny i dostępność</h2><div class="st-stats">'+
      stat('Z ceną',priced)+stat('Czekamy na ofertę',waiting)+stat('Wolne lub po rezerwacji',confirmed)+'</div>'+
      '<p class="muted">Za cały pobyt grupy · „od” nie obejmuje podatku. Cennik nie potwierdza wolnych miejsc. Wybierz kwotę lub „Zapytaj”, żeby otworzyć szkic i zapisać odpowiedź. Nie zmienisz terminu wyjazdu ani nie wyślesz wiadomości.</p>'+
      '<div class="st-scroll" tabindex="0" role="region" aria-label="Wszystkie terminy i obiekty"><table><thead><tr><th scope="col">Obiekt</th>'+cols+'</tr></thead><tbody>'+rows+'</tbody></table></div></section>';
  }
  const byId=id=>document.getElementById(id);
  const raise=node=>{
    node?.focus({preventScroll:true});
    node?.scrollIntoView({block:'start'});
  };
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('button[data-stay]');
    if(!b)return;
    const i=+b.dataset.i, ids=compareIds();
    switch(b.dataset.stay){
      case 'photo':showPhoto(i,+b.dataset.j);break;
      case 'choose':if(!J.stayFit(i).failed.length)J.update({hotel:i,focus:i});break;
      case 'map':J.focusHotel(i);break;
      case 'compare':{
        const compare=ids.includes(i)?ids.filter(k=>k!==i):[...ids,i].slice(0,4);
        J.update({compare});
        if(compare.includes(i))J.notify(compare.length===1?'Dodano. Wybierz drugi obiekt do porównania.':'Porównanie: '+compare.length+' z 4 obiektów.');
        break;
      }
      case 'remove':J.update({compare:ids.filter(k=>k!==i)});raise(document.querySelector('.st-compare'));break;
      case 'clear':J.update({compare:[]});raise(byId('st-search'));break;
      case 'jump':raise(document.querySelector('.st-compare'));break;
      case 'reset':J.update(J.stayFiltersDefault());raise(byId('st-search'));break;
      case 'price':if(!d.public)edit(i,J.s.term,true);break;
      case 'edit':if(!d.public)edit(i,b.dataset.period==null?J.s.term:+b.dataset.period);break;
    }
  });

  // Preserve the actual inputs across renders. Replacing a focused search field drops
  // its IME composition, cursor position or the mobile keyboard.
  const filter=(id,label,items)=>'<label>'+label+'<select data-st-filter="'+id+'">'+options(items,'')+'</select></label>';
  function mountFilters(){
    const towns=Object.fromEntries(hotels.filter(h=>h.town).map(h=>[h.town,h.town]));
    const prices={'':'Wszystkie',priced:'Z ceną',missing:'Bez ceny'};
    if(!d.public)prices.quote='Własna wycena';
    J.mount('stays','<div class="st-filter" role="search" aria-label="Znajdź nocleg">'+
      '<div class="st-line st-bar"><label class="st-search"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>'+
      '<input type="search" autocomplete="off" id="st-search" maxlength="120" placeholder="Nazwa lub adres" aria-label="Nazwa, miejscowość, adres lub wyciąg"></label>'+
      button('reset',0,'Wyczyść','aria-label="Wyczyść wszystkie filtry"')+'</div>'+
      '<div class="st-filter-grid">'+filter('townFilter','Miejscowość',{'':'Wszystkie',...towns})+
      filter('stayPrice','Cena',prices)+filter('stayOrder','Sortuj',{'':'Kolejność',price:'Najtaniej',name:'Nazwa A–Z',walk:'Dojście pieszo'})+'</div>'+
      '<details id="st-more"><summary>Więcej filtrów</summary><div class="st-filter-grid">'+
      filter('fitFilter','Wymagania',{all:'Wszystkie',possible:'Bez wykluczeń',verified:'Potwierdzone',failed:'Wykluczone',price:'Z ceną bez wykluczeń'})+
      (d.public?'':filter('stayStatus','Status oferty',{'':'Wszystkie',...labels}))+'</div></details>'+
      '<div class="st-count muted" role="status" aria-live="polite"></div></div>'+
      '<div id="st-compare"></div><div id="st-results"></div>');
    const input=byId('st-search');
    const sync=()=>{if(input.value!==(J.s.staySearch||''))J.update({staySearch:input.value})};
    input.addEventListener('input',ev=>{if(!ev.isComposing)sync()});
    input.addEventListener('compositionend',sync);
    byId('stays').addEventListener('change',ev=>{
      const k=ev.target.dataset.stFilter;
      if(['townFilter','stayOrder','fitFilter','stayPrice','stayStatus'].includes(k))J.update({[k]:ev.target.value});
    });
  }
  function syncFilters(ids){
    const s=J.s, root=byId('stays'), search=byId('st-search'), defaults=J.stayFiltersDefault();
    if(search.value!==(s.staySearch||''))search.value=s.staySearch||'';
    const extra=[];
    for(const node of root.querySelectorAll('[data-st-filter]')){
      const k=node.dataset.stFilter, v=s[k]||defaults[k];
      if(node.value!==v)node.value=v;
      if(v!==defaults[k]&&node.closest('details'))extra.push(node.selectedOptions[0]?.textContent);
    }
    const active=Object.entries(defaults).some(([k,v])=>s[k]&&s[k]!==v);
    root.querySelector('[data-stay=reset]').disabled=!active;
    byId('st-more').querySelector('summary').textContent=extra.length?'Filtry: '+extra.join(' · '):'Więcej filtrów';
    root.querySelector('.st-count').textContent='Obiekty: '+ids.length+' / '+hotels.length+' · ceny za pobyt dla '+party()+' os.';
  }
  J.onRender(()=>{
    if(!hotels.length)return;
    if(!byId('st-search'))mountFilters();
    const ids=J.visibleHotels();
    syncFilters(ids);
    const focus=document.activeElement, action=focus?.dataset?.stay, i=Number(focus?.dataset?.i);
    const source=focus?.closest('#st-results,#offers,#st-compare');
    const oldY=source?focus.getBoundingClientRect().top:0;
    const expanded=[...document.querySelectorAll('#st-results .st-card details[open]')].map(n=>n.closest('.st-card').id);
    J.mount('st-compare',comparison(compareIds()));
    J.mount('st-results',ids.length?ids.map(card).join(''):'<div class="card"><h3>Brak wyników</h3><p>Spróbuj innej nazwy lub zmień filtry. Wybór do budżetu pozostaje bez zmian.</p>'+button('reset',0,'Pokaż wszystkie obiekty')+'</div>');
    for(const id of expanded){
      const details=byId(id)?.querySelector('details');
      if(details)details.open=true;
    }
    if(!d.public){
      const host=byId('offers'), scroll=host.querySelector('.st-scroll')?.scrollLeft||0;
      const column=focus?.dataset?.period;
      J.mount('offers',offersGrid());
      host.querySelector('.st-scroll').scrollLeft=scroll;
      host.onclick=ev=>{
        const date=ev.target.closest('[data-date-col]');
        if(date){J.selectDate(+date.dataset.dateCol);return}
        const stay=ev.target.closest('[data-open-stay]');
        if(stay)J.showHotel(+stay.dataset.openStay);
      };
      if(source===host && column!=null){
        host.querySelector('[data-i="'+i+'"][data-period="'+column+'"]')?.focus({preventScroll:true});
        return;
      }
    }
    if(source && action && Number.isInteger(i) && (!J.s.mobileMap||innerWidth>950) && ['stays','offers'].includes(J.s.page)){
      const button=[...source.querySelectorAll('[data-stay]')].find(el=>el.dataset.stay===action && +el.dataset.i===i && !el.disabled);
      if(button){
        button.focus({preventScroll:true});
        if(['compare','choose'].includes(action))window.scrollBy(0,button.getBoundingClientRect().top-oldY);
      }
    }
  });
})();

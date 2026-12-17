(() => {
  'use strict';
  const J = window.J, e = J.e;
  const valid = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  const num = (x, fallback = 0) => valid(x) ? x : fallback;
  const cents = x => Math.round(x * 100 + 1e-8);
  const pl = new Intl.NumberFormat('pl-PL', {maximumFractionDigits: 2});
  const precise = new Intl.NumberFormat('pl-PL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const money = x => valid(x) ? (cents(x)%100?precise:pl).format(x) + ' zł' : 'Brak wyceny';
  const labels = ['km łącznie', 'l / 100 km', 'Paliwo zł/l', 'Opłaty zł'];
  const keys = ['km', 'consumption', 'fuel', 'road'];
  const transport = v => v.km * v.consumption / 100 * v.fuel + v.road;
  const split = (sum, n, i) => Math.floor(sum / n) + (i < sum % n ? 1 : 0);
  const grid = html => '<div class="jb-grid">' + html + '</div>';
  const line = (k, v, part) => '<div class="jb-line"><span>' + (part==null?'':'<i aria-hidden="true" class="jb-dot jb-part'+part+'"></i>')+ e(k) + '</span><b>' + e(v) + '</b></div>';
  const card = (title, body) => '<section class="card"><h2>' + e(title) + '</h2>' + body + '</section>';
  const hint = x => '<p class="muted">' + e(x) + '</p>';
  const input = (key, title, x, min=0, step='any') =>
    '<label>' + e(title) + '<input required type="number" step="' + step + '" min="' + min +
    '" max="9999999" name="' + key + '" value="' + (x==null?'':num(x)) + '"></label>';
  const select = (name, title, list, selected) => '<label>' + e(title) + '<select name="' + name + '">' +
    list.map(([value, label]) => '<option value="' + e(value) + '"' +
      (value === selected ? ' selected' : '') + '>' + e(label) + '</option>').join('') + '</select></label>';
  const check = (name,label,on) => '<label class="jb-check"><input type="checkbox" name="' +
    name + '"' + (on ? ' checked' : '') + '>' + e(label) + '</label>';
  const submit = '<div class="jb-submit"><button type="submit" class="btn">Zapisz i przelicz</button>'+
    '<small hidden class="jb-unsaved">Niezapisane zmiany</small></div>';
  const groupName = (m,i) => m.name || 'Osoba ' + (i+1);
  function config() {
    const d=J.data, s=J.s, c=d.calculator || {}, b=s.budget || {};
    const n=s.members?.length || d.people || 1;
    const people=s.members?.length ? s.members : Array.from({length:n}, (_,i)=>({active:i<n-num(c.passive)}));
    const rate=s.rate>0 ? Number(s.rate) : num(c.rate,1);
    const ski=Array.isArray(d.passRates) && d.passRates.length>1;
    const costs=d.costs || [];
    const amount=id=>costs.filter(x=>x.id===id&&x.currency==='PLN').reduce((sum,x)=>sum+x.unit*x.qty/n,0);
    const policy=num(b.policy,num(c.policy,num(amount('policy'))));
    const food=num(b.food,num(c.food,valid(c.common)?Math.max(c.common-num(c.policy,num(amount('policy'))),0):num(amount('food'))));
    const activeExtra=num(b.activeExtra,num(c.activeExtra));
    const passiveExtra=num(b.passiveExtra,num(c.passiveExtra));
    const cars=Array.from({length:num(s.cars,num(c.cars))},(_,i)=>
      Object.fromEntries([...keys,'seats'].map(k=>[k,num(b.vehicles?.[i]?.[k],num(b[k],num(c[k],k==='seats'?0:null)))])));
    const who=people.map((m,i)=>[i,groupName(m,i)]);
    return {d,s,c,b,n,people,who,rate,food,policy,activeExtra,passiveExtra,cars,ski,costs};
  }
  // Work in grosze; distribute remainders deterministically so individual balances add up.
  function calculate(o=config()) {
    const {d,s,b,n,people,rate,food,policy,activeExtra,passiveExtra,cars,ski,costs}=o;
    const hasHotel=!!d.lodgings?.length;
    const offer=hasHotel ? J.stayEUR() : ((d.lite||J.isCustom()) && d.days.length>1 ? null : 0);
    let stay=valid(offer) ? cents(offer*rate) : null;
    const quote=s.offers?.[s.hotel+':'+s.term]?.price;
    const partial=stay!=null && d.lodgings?.[s.hotel]?.includesTax===false && !(valid(quote)&&quote>0);
    const assigned=cars.map((_,k)=>people.map((m,i)=>m.car===k+1?i:-1).filter(i=>i>=0));
    const complete=!!cars.length && assigned.every(a=>a.length) && assigned.flat().length===n;
    const byCar=b.split==='car' && complete;
    const fares=cars.map(v=>keys.every(k=>valid(v[k])) ? cents(transport(v)) : null);
    const drive=fares.includes(null)?null:fares.reduce((a,x)=>a+x,0);
    const excluded=['food','policy'];
    if(hasHotel) excluded.push('hotel','tax');
    if(cars.length) excluded.push('cars');
    if(ski) excluded.push('passes');
    if(valid(o.c.activeExtra)) excluded.push('ski');
    if(valid(o.c.passiveExtra)) excluded.push('walk');
    let other=0, unsupported=false;
    const breakdown=[];
    const fixed=costs.filter(x=>!excluded.includes(x.id)||(['food','policy'].includes(x.id)&&x.currency!=='PLN'));
    for(const k of fixed){
      if(!['PLN','EUR'].includes(k.currency)){unsupported=true;continue;}
      const value=cents(k.unit*k.qty*(k.currency==='EUR'?rate:1));
      if(['hotel','tax'].includes(k.id)){
        if(stay!==null)stay+=value;
      }else {
        other+=value;
        if(value)breakdown.push([k.label||k.id,value/100]);
      }
    }
    const empty=!hasHotel&&!costs.length&&!cars.length&&!d.lite&&!['common','food','policy','activeExtra','passiveExtra'].some(k=>valid(b[k])||valid(o.c[k]));
    const missing=stay===null || drive===null || unsupported || empty;
    // Preserve all grosze when a group-level item (e.g. 100 zł) is divided by three.
    const foodTotal=cents(food*n),policyTotal=cents(policy*n);
    const rows=people.map((m,i)=>{
      const local=!!s.local?.[i] && !!d.localPassRates?.length;
      const rates=local?d.localPassRates:d.passRates;
      const days=ski && m.active!==false?num(s.passes?.[i]):0;
      const unavailable=!!days && (J.isCustom() || !valid(rates?.[days]));
      const pass=unavailable?null:days?cents(rates[days]*rate):0;
      const riders=assigned[m.car-1];
      const ride=drive===null?null:byCar ? split(fares[m.car-1],riders.length,riders.indexOf(i)) : split(drive,n,i);
      const extras=cents(m.active===false?passiveExtra:activeExtra)+cents(num(m.extras));
      const base=missing ? null : split(stay+other+foodTotal+policyTotal,n,i)+ride+extras;
      const total=missing||unavailable?null:base+pass;
      const paid=cents(num(m.paid));
      return {base:missing?null:base/100,total:total==null?null:total/100,ride:ride==null?null:ride/100,
        pass:unavailable?null:pass/100,days,local,extras:extras/100,unavailable,
        paid:paid/100,balance:total==null?null:(total-paid)/100};
    });
    const passTotal=rows.reduce((a,r)=>a+cents(num(r.pass)),0);
    const without=missing?null:rows.reduce((a,r)=>a+cents(r.base),0);
    const avg=missing?null:(stay+other+drive+foodTotal+policyTotal)/n/100;
    const unknown=rows.some(r=>r.unavailable);
    return {total:missing||unknown?null:(without+passTotal)/100,without:missing?null:without/100,
      active:missing?null:cents(avg+activeExtra)/100,passive:missing?null:cents(avg+passiveExtra)/100,
      passTotal:unknown?null:passTotal/100,stay:stay===null?null:stay/100,drive:drive===null?null:drive/100,
      rows,assigned,byCar,other:other/100,breakdown,unsupported,unknown,complete,fares,empty,partial};
  }
  J.calculate=()=>calculate();

  const alert = x => '<p class="jb-warning">'+e(x)+'</p>';
  const status = (x,partial) => {
    if(x.balance===null || partial)return 'Wpłacono '+money(x.paid)+' · saldo po pełnej wycenie';
    if(!x.balance)return 'Rozliczono';
    return (x.balance<0?'Nadpłata ':'Do wpłaty ')+money(Math.abs(x.balance));
  };
  const passName = (d,x) => !x.days ? 'Bez karnetu' :
    (x.local ? d.localPassLabel||'Lokalny' : d.passLabel||'Regionalny')+' · '+x.days+' d.';
  function passes(o,r){
    const {d,s,people,who}=o;
    const riders=who.filter(([i])=>people[i].active!==false);
    if(!o.ski || !riders.length) return '';
    if(J.isCustom())return card('Karnety',hint('Brak taryfy dla nowej daty. Wybrane dni jazdy zachowano, ale bez wyceny.'));
    const p=riders.find(([i])=>i===s.passPerson)?.[0] ?? riders[0][0];
    const chip=(attr,k,title,on)=>'<button type="button" class="btn" data-'+attr+'="'+k+
      '" aria-pressed="'+on+'">'+e(title)+'</button>';
    const local=r.rows[p].local, rates=local?d.localPassRates:d.passRates;
    const areas=d.localPassRates?.length?
      '<div class="jb-chips">'+chip('area',0,d.passLabel||'Regionalny',!local)+chip('area',1,d.localPassLabel||'Lokalny',local)+'</div>':'';
    const choices=rates.map((v,i)=>!i?chip('days',0,'Bez karnetu',!r.rows[p].days):!valid(v)?
      '<button class="btn" type="button" disabled>'+i+' d. · brak ceny</button>':
      chip('days',i,i+' d. · '+pl.format(v)+' €',r.rows[p].days===i)).join('');
    const row=r.rows[p];
    const group=riders.length>1&&!row.unavailable?
      '<button type="button" class="btn jb-bulk" data-pass-all>'+e(row.days?'Ustaw wszystkim jeżdżącym':'Usuń karnety jeżdżących')+' ('+riders.length+')</button>':'';
    return card('Karnet na osobę',select('jb-pass','Zmieniasz tylko dla',riders,p)+areas+
      '<div class="jb-chips" data-person="'+p+'">'+choices+'</div>'+
      '<div class="jb-pass-price" aria-live="polite">'+line(who[p][1]+' · dopłata',money(row.pass))+
      line(who[p][1]+(r.partial?' · od':' · razem'),money(row.total))+'</div>'+group+
      hint('Kolejne dni jazdy. Zmiana rodzaju zeruje liczbę dni tej osoby. '+(local&&d.localPassNote?d.localPassNote:'Dopasuj zasięg karnetu do trasy.'))+
      '<details data-jb-expand="riders"><summary>Karnety grupy · '+money(r.passTotal)+'</summary>'+riders.map(([i,name])=>line(name+' · '+passName(d,r.rows[i]),money(r.rows[i].pass))).join('')+'</details>');
  }
  function budget(o,r){
    const {people,food,policy,n,rate,b,cars,ski}=o;
    const reserve=num(b.reserve,num(o.c.reserve,10));
    const optional=r.rows.reduce((a,x)=>a+cents(x.extras),0)/100;
    const tiers=valid(r.total)?'<details data-jb-expand="tiers"><summary>Trzy warianty wydatków</summary>'+
      line('Minimum · bez dodatków',money(r.total-optional))+
      line('Realistyczny · z dodatkami',money(r.total))+
      line('Komfortowy · +'+reserve+'% rezerwy',money(r.total*(1+reserve/100)))+
      hint('Minimum pomija tylko zaplanowane dodatki grupowe i osobiste. Wybrane karnety pozostają we wszystkich wariantach.')+'</details>':'';
    const lodging=o.d.lodgings?.[o.s.hotel];
    const subtotals=[['Nocleg',r.stay],['Dojazd',r.drive],[o.d.lite?'Poza noclegiem':'Jedzenie i polisa',(food+policy)*n],['Dodatki',optional+r.other],['Karnety',r.passTotal]];
    const strip=valid(r.total)&&r.total>0?'<div class="jb-strip" aria-hidden="true">'+subtotals.map(([key,x],i)=>x?
      '<span class="jb-part'+i+'" style="flex:'+x+'" title="'+e(key+' · '+money(x))+'"></span>':'').join('')+'</div>':'';
    const cost=(title,amount,part)=>line(title,money(amount),strip&&amount?part:null);
    const totals=card('Koszty grupy',
      (lodging?'<div class="jb-context">'+e(lodging.name)+' · '+e(J.terms()[o.s.term].label)+'</div>':'')+
      (r.partial?alert('Kwoty są szacunkowe. Dolicz podatek miejscowy. Dopiero pełna wycena z opłatami pozwoli rozliczyć wyjazd.'):'')+
      strip+cost('Nocleg',r.stay,0)+(cars.length?cost('Dojazd autami',r.drive,1):'')+
      (o.d.lite?cost('Poza noclegiem · szacunek',food*n,2):cost('Wyżywienie',food*n,2)+cost('Ubezpieczenie',policy*n,2))+
      cost('Dodatki',optional,3)+r.breakdown.map(([label,value])=>cost(label,value,3)).join('')+
      (ski?line('Bez karnetów',money(r.without))+cost('Karnety',r.passTotal,4):'')+
      '<div class="jb-sum">'+line((r.partial?'Szacunek od':'Razem')+' · '+n+' os.',money(r.total))+'</div>'+
      (o.d.lite?hint('Wersja podstawowa: nocleg i szacunkowe wydatki poza noclegiem. Pełny koszt wymaga sprawdzenia.'): '')+
      (r.stay===null?alert(!o.d.lodgings.length?'Brak ceny za nocleg w tym planie. Uzupełnij dane w czacie.':'Brak wyceny lub baza nie spełnia wymagań. Sprawdź obiekt dla tego terminu.'):'')+
      (r.unknown?alert(J.isCustom()?'Brak stawek karnetów na ten termin. Suma bez karnetów jest osobno.':'Nie ma ceny wybranego karnetu. Wybierz ponownie liczbę dni.'):'')+
      (r.drive===null?alert('Brak kosztu dojazdu. Uzupełnij puste pola w sekcji Dojazd. Jeżeli nie ma opłat, wpisz zero.'):'')+
      (r.empty?alert('Nie dodano danych kosztowych. Uzupełnij założenia.'):'')+
      (r.unsupported?alert('Przelicz pozycje w walutach innych niż PLN i EUR przed sumowaniem.'):'')+
      (valid(r.total)?line('Z rezerwą '+reserve+'%',money(r.total*(1+reserve/100))):'')+
      hint('Rezerwa jest opcjonalna i nie zwiększa kwot do rozliczenia.')+tiers);
    const paid=r.rows.reduce((a,x)=>a+cents(x.paid),0);
    const balance=paid&&!o.d.public?line('Wpłacono łącznie',money(paid/100))+
      (valid(r.total)&&!r.partial?line('Do zebrania',money(r.rows.reduce((a,x)=>a+cents(Math.max(0,x.balance)),0)/100))+
        line('Nadpłaty',money(r.rows.reduce((a,x)=>a+cents(Math.max(0,-x.balance)),0)/100)):''):'';
    const rows=card('Podział między osoby',balance+
      hint(o.d.public?'Kwoty według publicznych cen, bez prywatnych dodatków i wpłat.':(r.byCar?'Dojazd według obsady aut.':'Koszty wspólne dzielone po równo.')+' Każda osoba ma własne dodatki'+(ski?' i karnet.':'.'))+
      people.map((m,i)=>{
      const x=r.rows[i];
      return line(groupName(m,i),(r.partial&&valid(x.total)?'od ':'')+money(x.total))+
        '<div class="muted">'+(cars.length?'Dojazd autami '+money(x.ride)+' · ':'')+'Dodatki '+money(x.extras)+(ski?' · Karnet '+money(x.pass):'')+
        (paid&&!o.d.public?'<br><b>'+e(status(x,r.partial))+'</b>':'')+'</div>';
    }).join(''));
    const controls='<form data-jb="expenses">'+grid(
      input('rate','Kurs EUR/PLN',rate,0.01)+input('food',o.d.lite?'Poza noclegiem · zł/os.':'Jedzenie · zł/os.',food)+
      (o.d.lite?'':input('policy','Polisa · zł/os.',policy))+input('activeExtra',ski?'Na stoku · zł/os.':'Dodatki · zł/os.',o.activeExtra)+
      (ski?input('passiveExtra','Poza stokiem · zł/os.',o.passiveExtra):'')+
      input('reserve','Rezerwa %',reserve))+
      hint('Podaj kwoty za cały wyjazd. Przy noclegu z posiłkami odejmij je z budżetu żywności.')+submit+'</form>';
    const assigned=cars.map((v,k)=>{
      const crew=r.assigned[k], driver=crew.filter(i=>people[i].driver);
      const issues=[!driver.length?'wyznacz kierowcę':'',v.seats && v.seats<crew.length?'za mało miejsc':''].filter(Boolean);
      return '<fieldset><legend>Auto '+(k+1)+' · '+money(r.fares[k]===null?null:r.fares[k]/100)+'</legend>'+
        (o.d.public?'':hint((crew.map(i=>groupName(people[i],i)).join(', ')||'Brak przydziałów')+
        (issues.length?' · '+issues.join(' · '):'')))+grid(keys.map((key,i)=>input(k+'-'+key,labels[i],v[key])).join('')+
        input(k+'-seats','Miejsca ze sprzętem (0 = brak danych)',v.seats,0,1))+'</fieldset>';
    }).join('');
    const transportPanel=cars.length?card('Dojazd',hint('Kilometry w obie strony z przejazdami na miejscu. Opłaty obejmują winiety i parking, jeśli nie są już w cenie noclegu.')+
      (b.split==='car' && !r.complete?hint('Na razie dojazd dzielimy po równo. Przypisz każdą osobę do auta i obsadź wszystkie auta.'):'')+
      '<form data-jb="cars">'+(o.d.public?'':select('split','Podział dojazdu',[['equal','Po równo'],['car','Według obsady aut']],b.split||'equal'))+assigned+submit+'</form>'):'';
    return draftNotice+'<div class="jb-layout"><div>'+totals+passes(o,r)+rows+'</div><div>'+card('Założenia kosztów',controls)+transportPanel+'</div></div>';
  }

  function peoplePanel(o,r){
    if(o.d.public) return card('Grupa',hint('Kopia dla uczestników · bez przydziałów i wpłat.'));
    const autos=[[0,'Bez przydziału'],...o.cars.map((_,k)=>[k+1,'Auto '+(k+1)])];
    const fields=o.people.map((m,i)=>{
      const str=(key,title,max)=>'<label>'+title+'<input name="'+key+'" maxlength="'+max+'" value="'+e(m[key]||'')+'"></label>';
      const x=r.rows[i];
      const meta=[m.confirmed?'Potwierdzono':'Do potwierdzenia',o.ski?(m.active===false?'Bez jazdy':m.sport==='board'?'Snowboard':'Narty'):'',
        o.cars.length?(m.car?'Auto '+m.car+(m.driver?' · kierowca':''):'Bez auta'):'',m.room?'Pokój: '+m.room:''].filter(Boolean).join(' · ');
      return '<details class="card jb-member" data-jb-expand="member-'+i+'" '+(!i?'open':'')+'><summary>'+
        '<b>'+e(groupName(m,i))+'</b><strong>'+(r.partial&&valid(x.total)?'od ':'')+money(x.total)+'</strong>'+
        '<span class="muted">'+e(meta)+'</span></summary>'+
        '<form data-jb="member" data-i="'+i+'">'+grid(str('name','Pseudonim',40)+str('room','Pokój',32)+
          select('partner','Wspólny pokój z',[[0,'Bez preferencji'],...o.who.filter(([j])=>i!==j).map(([j,n])=>[j+1,n])],m.partner||0)+
          (o.ski?select('sport','Aktywność',[['ski','Narty'],['board','Snowboard'],['none','Bez jazdy']],m.active===false?'none':m.sport||'ski'):'')+
          (o.cars.length?select('car','Transport',autos,m.car||0):'')+
          input('extras','Własne dodatki · zł',num(m.extras),0,0.01)+input('paid','Wpłacono · zł',num(m.paid),0,0.01))+
          '<div class="jb-chips">'+check('confirmed','Potwierdzenie udziału',m.confirmed)+
          (o.cars.length?check('driver','Kierowca',m.driver):'')+'</div>'+hint(status(x,r.partial))+submit+'</form></details>';
    }).join('');
    const seats=o.cars.map((v,k)=>{
      const crew=r.assigned[k];
      const problems=[!crew.some(i=>o.people[i].driver)?'brak kierowcy':'',v.seats&&crew.length>v.seats?'za mało miejsc':''].filter(Boolean);
      return line('Auto '+(k+1)+' · '+crew.length+(v.seats?' / '+v.seats:'')+' os.',
        problems.join(' · ')||'Obsadzone');
    }).join('');
    const unassigned=o.people.filter(m=>!m.car).length;
    return draftNotice+card('Skład grupy',line('Potwierdzono',o.people.filter(x=>x.confirmed).length+' / '+o.n)+
      (o.cars.length?seats+line('Czeka na przydział do auta',unassigned):'')+
      hint('Koszty dzielimy między całą grupę, także osoby oczekujące na potwierdzenie.'+(o.ski?' Wybór „Bez jazdy” usuwa karnet tej osoby.':''))+
      (o.n>1?hint((o.cars.length?'Propozycja podziału obsadza auta najpierw kierowcami. ':'')+'Wzajemne wskazanie pary pozwala przypisać wspólny pokój. Sprawdź liczbę miejsc i łóżek.')+
      '<button class="btn" type="button" data-distribute>Rozdziel nieprzypisanych</button>':'')+
      '<button class="btn" type="button" data-expand-all>Rozwiń wszystkie</button>')+
      '<div class="jb-people">'+fields+'</div>';
  }
  function distribute(o) {
    const members=o.people.map(m=>({...m})), used=new Set(members.map(m=>m.room));
    const sizes=o.cars.map((_,k)=>members.filter(m=>m.car===k+1).length);
    const drivers=o.cars.map((_,k)=>members.filter(m=>m.car===k+1 && m.driver).length);
    members.slice().sort((a,b)=>Number(!!b.driver)-Number(!!a.driver)).forEach(m=>{
      if(m.car>0 && m.car<=o.cars.length) return;
      const slots=o.cars.map((_,k)=>k).filter(k=>!o.cars[k].seats||sizes[k]<o.cars[k].seats);
      slots.sort((a,b)=>(m.driver?drivers[a]-drivers[b]:0)||sizes[a]-sizes[b]);
      if(!slots.length){m.car=0;return;}
      const k=slots[0];m.car=k+1;sizes[k]++;if(m.driver) drivers[k]++;
    });
    let next=1;
    members.forEach((m,i)=>{
      const other=members[m.partner-1];
      if(!other || other.partner!==i+1 || m.room || other.room) return;
      while(used.has('Para '+next)) next++;
      m.room=other.room='Para '+next++;
    });
    J.update({members});
  }
  // Keep only user-edited fields, never overwrite another card's draft on a rerender.
  const drafts=new Map();
  const draftNotice='<div class="jb-drafts" hidden><span role="status"></span>'+
    '<button type="button" class="btn primary" data-save-drafts>Zapisz wszystkie</button>'+
    '<button type="button" class="btn" data-discard-drafts>Odrzuć zmiany</button></div>';
  const formId=f=>f.dataset.jb+':'+(f.dataset.i||'');
  const forms=()=>Array.from(document.querySelectorAll('form[data-jb]'));
  const value=field=>field.type==='checkbox'?field.checked:field.value;
  const baseline=new WeakMap();
  const mark=f=>{
    const dirty=drafts.has(formId(f));
    f.querySelector('.jb-unsaved').hidden=!dirty;
    f.closest('.card').classList.toggle('jb-dirty',dirty);
  };
  function showDrafts(){
    document.querySelectorAll('.jb-drafts').forEach(bar=>{
      bar.hidden=!drafts.size;
      bar.querySelector('span').textContent=drafts.size?'Niezapisane formularze: '+drafts.size+'. Kwoty uwzględniają tylko zapisane zmiany.':'';
    });
  }
  function draftInput(ev){
    const field=ev.target,f=field.closest('form[data-jb]');
    if(!f||!field.name)return;
    const id=formId(f),patch=drafts.get(id)||new Map();
    if(baseline.get(field)===value(field)&&!field.validity.badInput)patch.delete(field.name);
    else patch.set(field.name,value(field));
    if(patch.size)drafts.set(id,patch);else drafts.delete(id);
    mark(f);showDrafts();
  }
  function restoreDrafts(){
    const ids=new Set();
    for(const f of forms()){
      const id=formId(f),patch=drafts.get(id);
      ids.add(id);
      for(const field of f.elements)if(field.name)baseline.set(field,value(field));
      if(!patch)continue;
      for(const [name,v] of patch){
        const field=f.elements.namedItem(name);
        if(!field){patch.delete(name);continue}
        if(field.type==='checkbox')field.checked=v;
        else{
          field.value=v;
          if(field.tagName==='SELECT' && field.selectedIndex===-1){
            field.value=baseline.get(field);patch.delete(name);
          }
        }
      }
      if(!patch.size)drafts.delete(id);
      mark(f);
    }
    for(const id of drafts.keys())if(!ids.has(id))drafts.delete(id);
    showDrafts();
  }
  function collect(f,o,patch){
    const values=new FormData(f),get=k=>Number(values.get(k));
    if(f.dataset.jb==='expenses'){
      const budget=patch.budget??={...o.b};
      for(const k of ['food','policy','activeExtra','passiveExtra','reserve']) if(values.has(k)) budget[k]=get(k);
      patch.rate=get('rate');
    } else if(f.dataset.jb==='cars'){
      const budget=patch.budget??={...o.b};
      budget.split=values.get('split')||'equal';
      budget.vehicles=(budget.vehicles||[]).slice();
      o.cars.forEach((v,i)=>{budget.vehicles[i]=Object.fromEntries([...keys,'seats'].map(k=>[k,get(i+'-'+k)]));});
    } else {
      const i=+f.dataset.i,members=patch.members??=o.people.slice(),m={...members[i]};
      for(const k of ['name','room']) m[k]=values.get(k).trim();
      for(const k of ['partner','paid','extras','car']) m[k]=get(k);
      m.driver=values.has('driver');m.confirmed=values.has('confirmed');
      if(o.ski){m.sport=values.get('sport');m.active=m.sport!=='none';}
      members[i]=m;
      if(!m.active)(patch.passes??=[...o.s.passes])[i]=0;
    }
  }
  function save(list){
    if(!list.length)return true;
    const o=config(),patch={};
    for(const f of list){
      if(!f.checkValidity()){
        const page=f.closest('.page').id,id=formId(f);
        if(o.s.page!==page)J.go(page);
        const form=forms().find(v=>formId(v)===id),details=form.closest('details');
        if(details)details.open=true;
        form.scrollIntoView({block:'center'});
        form.reportValidity();
        return false;
      }
      collect(f,o,patch);
    }
    if(!J.validate({...J.s,...patch})){J.notify('Sprawdź dane w formularzu.');return false}
    list.forEach(f=>drafts.delete(formId(f)));
    J.update(patch);
    return true;
  }
  J.hasBudgetDrafts=()=>drafts.size>0;
  J.saveBudgetDrafts=()=>save(forms().filter(f=>drafts.has(formId(f))));
  window.addEventListener('beforeunload',ev=>{
    if(drafts.size){ev.preventDefault();ev.returnValue=true}
  });
  function edit(ev){
    if(!ev.target.matches('form[data-jb]'))return;
    ev.preventDefault();
    if(save([ev.target]))J.notify('Przeliczono koszty.');
  }
  function applyPass(o,i){
    const rows=calculate(o).rows,row=rows[i];
    if(!row||row.unavailable)return;
    const n=o.people.filter(m=>m.active).length;
    const question=row.days?passName(o.d,row)+' za '+money(row.pass)+' na osobę. Razem '+money(cents(row.pass)*n/100)+'.':
      'Karnety wszystkich jeżdżących zostaną wyzerowane.';
    if(!confirm(question+' Zamienić wybór dla '+n+' osób? Osoby bez jazdy pozostaną bez zmian.'))return;
    const passes=o.s.passes.map((v,k)=>o.people[k].active?row.days:v);
    const local=o.s.local.map((v,k)=>o.people[k].active?row.local:v);
    J.update({passes,local});
    J.notify('Zmieniono karnety dla '+n+' osób.');
  }
  function bind(node) {
    if(!node) return;
    node.onsubmit=edit;
    node.oninput=draftInput;
    node.onchange=ev=>{
      if(ev.target.name==='jb-pass') J.update({passPerson:+ev.target.value});
      else draftInput(ev);
    };
    node.onclick=ev=>{
      const target=ev.target.closest('button');
      if(!target) return;
      const o=config();
      if(target.hasAttribute('data-save-drafts'))return J.saveBudgetDrafts();
      if(target.hasAttribute('data-discard-drafts')){
        if(confirm('Odrzucić niezapisane zmiany w budżecie i uczestnikach?')){drafts.clear();J.render()}
        return;
      }
      if(target.hasAttribute('data-expand-all')){
        const cards=Array.from(node.querySelectorAll('.jb-member'));
        const expand=cards.some(c=>!c.open);
        cards.forEach(c=>c.open=expand);
        target.textContent=expand?'Zwiń wszystkie':'Rozwiń wszystkie';
        return;
      }
      if(target.hasAttribute('data-distribute')){
        if(drafts.size&&(!confirm('Zapisać zmiany przed podziałem?')||!J.saveBudgetDrafts()))return;
        return distribute(config());
      }
      const index=node.querySelector('[data-person]')?.dataset.person;
      if(index===undefined) return;
      const passes=[...(o.s.passes||[])];
      if(target.hasAttribute('data-pass-all'))return applyPass(o,+index);
      if(target.hasAttribute('data-area')){
        const local=[...(o.s.local||[])];
        if(!!local[index]===!!+target.dataset.area) return;
        local[index]=!!+target.dataset.area;
        passes[index]=0;
        J.update({passes,local});
      } else if(target.hasAttribute('data-days')){
        passes[index]=+target.dataset.days;
        J.update({passes});
      }
    };
  }
  J.onRender(()=>{
    const o=config(),r=calculate(o);
    for(const [id,html] of [['budget',budget(o,r)],['people',peoplePanel(o,r)],['quickPass',passes(o,r)]]){
      const node=document.getElementById(id);
      if(!node)continue;
      const open=new Map(Array.from(node.querySelectorAll('details[data-jb-expand]'),x=>[x.dataset.jbExpand,x.open]));
      J.mount(id,html);bind(document.getElementById(id));
      node.querySelectorAll('details[data-jb-expand]').forEach(x=>{if(open.has(x.dataset.jbExpand))x.open=open.get(x.dataset.jbExpand)});
      const expand=node.querySelector('[data-expand-all]');
      if(expand && !node.querySelector('.jb-member:not([open])'))expand.textContent='Zwiń wszystkie';
    }
    restoreDrafts();
  });
})();

// Import a narrow, text-only interchange format. Never accept scripts, HTML, state or external assets.
(() => {
  const J=window.J;
  if(!J.data.demo || J.data.public)return;
  document.getElementById('banner').classList.add('sample');
  const prompt = `Pomóż zaplanować podróż po polsku. Zadaj do 3 pytań na rundę: ustal kierunek, daty, start, skład, budżet i ograniczenia. Porównaj opcje i dopracuj wybraną trasę. Jeżeli możesz, sprawdź bieżące źródła, dojazdy i noclegi. Brak weryfikacji zaznacz; nie zmyślaj ani nie rezerwuj. Nie umieszczaj danych osobowych.
Na końcu oddaj TYLKO poprawny JSON do JournAI Start, bez Markdown, o następujących kluczach:
{"title":"Nazwa wyjazdu","start":"RRRR-MM-DD","people":2,"rate":4.3,"otherPLN":900,"stays":[{"name":"Obiekt","town":"Miejscowość","address":"Adres","eur":null,"note":"Warunki i źródło"}],"days":[{"title":"Tytuł","items":["10:00 · Program"],"planB":"Alternatywa"}],"tips":["Transport i założenia kosztowe"],"packing":["Co spakować"],"sources":[]}
Zastąp wartości przykładu własnymi. Dni po kolei od przyjazdu do wyjazdu włącznie; bez luk. Każdy nocleg to alternatywna baza na cały pobyt, eur = pełna cena w euro dla grupy albo null. Jeśli brak jednej bazy, podaj stays:[] i opisz noclegi w dniach. rate = przyjęty kurs PLN za EUR; otherPLN = szacunek wszystkiego poza noclegiem na osobę w PLN za cały wyjazd. Uwzględnij założenia w tips. Źródła tylko faktycznie sprawdzone jako obiekty {"title":"Nazwa","url":"https://...","checked":"RRRR-MM-DD"}. Wartości liczbowe bez spacji i jednostek.`;
  const root=document.getElementById('starter');
  root.innerHTML='<details class="card"><summary>Stwórz własny plan z AI <span>Bez instalacji →</span></summary>'+
    '<p>1. Wklej polecenie do wybranego czatu AI. Odpowiedz na pytania i poproś o końcowy JSON.</p>'+
    '<textarea aria-label="Polecenie do czatu" rows="4" readonly></textarea><button type="button">Kopiuj polecenie</button>'+
    '<p>2. Wklej sam JSON. Dane zostają w tej przeglądarce. Nie podawaj nazwisk, dokumentów ani kodów rezerwacji.</p>'+
    '<textarea aria-label="Odpowiedź JSON" rows="6" maxlength="400000" placeholder="Wklej tutaj odpowiedź z czatu…"></textarea>'+
    '<p class="muted">Tryb podstawowy: jeden termin, plan dni, alternatywne noclegi, uproszczony budżet i pakowanie. Bez automatycznej weryfikacji. Przed otwarciem linków sprawdź źródła.</p>'+
    '<button type="button" class="primary">Pobierz mój HTML</button><p role="status"></p></details>';
  const [instruction,input]=root.querySelectorAll('textarea'), [copy,generate]=root.querySelectorAll('button'), result=root.querySelector('[role=status]');
  instruction.value=prompt;
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(prompt);copy.textContent='Skopiowano'}catch{instruction.focus();instruction.select();copy.textContent='Zaznaczono · skopiuj ręcznie'}};
  const check=(v,field)=>{if(!v)throw new Error('Sprawdź pole: '+field+'.')};
  function text(x,field){check(typeof x==='string' && x.trim().length && x.length<=4000,field);return x.trim()}
  function number(x,min,max,field){check(Number.isFinite(x)&&x>=min&&x<=max,field);return x}
  function list(x,max,field){check(Array.isArray(x)&&x.length<=max,field);return x}
  function strings(x,field){return list(x,100,field).map(i=>text(i,field))}
  const day=86400000, iso=t=>new Date(t).toISOString().slice(0,10);
  function date(x,key){
    check(typeof x==='string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x)) && iso(Date.parse(x))===x,key);
    return x;
  }
  function parse(x){
    check(x&&typeof x==='object','JSON');
    const start=date(x.start,'start'),title=text(x.title,'title');
    const people=number(x.people,1,100,'people');check(Number.isInteger(people),'people');
    const days=list(x.days,120,'days').map((v,i)=>({
      id:'day'+i,date:iso(Date.parse(start)+day*i),title:text(v?.title,'days.title'),
      items:strings(v.items,'days.items'),planB:v.planB?text(v.planB,'planB'):''
    }));
    check(days.length && days.every(r=>r.items.length),'days, min. 1 dzień z programem');
    const end=days.at(-1).date;
    const lodgings=list(x.stays||[],20,'stays').map((v,i)=>({
      id:'stay'+i,name:text(v?.name,'stays.name'),town:text(v.town,'stays.town'),
      address:v.address?text(v.address,'stays.address'):'',description:v.note?text(v.note,'stays.note'):'',
      prices:[v.eur==null?null:number(v.eur,0.01,10000000,'stays.eur')],priceNote:'Szacunek AI · sprawdź cenę i dostępność.'
    }));
    const sources=list(x.sources||[],80,'sources').map((v,i)=>{
      const url=text(v?.url,'sources.url');
      check(/^https:\/\/[^\s]+$/i.test(url),'sources.url');
      const u=new URL(url);check(!u.username&&!u.password,'sources.url');
      return {id:'src'+i,title:text(v.title,'sources.title'),url:u.href,checked:date(v.checked,'sources.checked'),status:'Według czatu · sprawdź'};
    });
    return {schema:1,id:'journey-'+Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),version:1,
      title,people,start,end,days,lodgings,sources,lite:true,places:[],costs:[],
      terms:[{start,end,label:[start,end].map(s=>s.split('-').reverse().join('.')).join(' – ')}],
      status:'Szkic AI · sprawdź źródła i ceny',cover:{headline:title,region:'JournAI / Start',note:'Budżet uproszczony. Zweryfikuj daty, dostępność i koszty przed wyjazdem.'},
      calculator:{cars:0,rate:number(x.rate,0.01,100,'rate'),food:number(x.otherPLN,0,10000000,'otherPLN')},
      sections:[{id:'practical',title:'Informacje i założenia',group:'W drodze',items:strings(x.tips||[],'tips')}],
      checklists:{'Przed wyjazdem':strings(x.packing||[],'packing')}};
  }
  generate.onclick=()=>{
    try{
      check(input.value.length<=400000,'wielkość danych');
      const data=parse(JSON.parse(input.value.trim().replace(/^`{3}(?:json)?\s*/i,'').replace(/\s*`{3}$/,'')));
      J.downloadPlan(data);
      result.textContent='Przygotowano: '+data.title+' · dni: '+data.days.length+'. Otwórz pobrany HTML w przeglądarce.';
    }catch(err){
      result.textContent=err.message.startsWith('Sprawdź pole:')?err.message:'Nieprawidłowy format. Poproś czat o poprawny JSON bez dopisków i prawidłowe adresy HTTPS.';
    }
  };
})();

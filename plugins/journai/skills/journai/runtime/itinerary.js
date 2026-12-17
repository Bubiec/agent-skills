// Daily slots follow the chosen term. Stable content IDs follow a moved day or activity.
(() => {
  const J = window.J, {e, rich} = J;
  const byId = id => document.getElementById(id);
  const items = xs => Array.isArray(xs) ? xs : [];
  let editing=false, onlyMissing=false, topic='W drodze';
  const short = new Intl.DateTimeFormat('pl-PL', {weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC'});
  const long = new Intl.DateTimeFormat('pl-PL', {weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  const ms = 86400000;
  const time = iso => typeof iso==='string' ? Date.parse(iso+'T00:00:00Z') : NaN;
  function rows(order, defaults) {
    if (!Array.isArray(order) || order.length !== defaults.length) return defaults;
    const valid = new Set(order);
    return valid.size===defaults.length && defaults.every(k=>valid.has(k)) ? order : defaults;
  }
  function model(){
    const t=J.data, s=J.s, term=J.terms()[s.term] || t, days=items(t.days);
    const start=time(term.start), end=time(term.end);
    const ids=days.map(d=>d.id), all=new Map(), initial=Object.create(null);
    const order=rows(s.dayOrder,ids);
    days.forEach(d=>{
      initial[d.id]=items(d.items).map((text,index)=>{
        const id=JSON.stringify([d.id,index]);
        all.set(id,{text,label:d.labels?.[index]||'',origin:d.id});
        return id;
      });
    });
    let groups=initial;
    const a=s.activityOrder;
    if(a && ids.every(id=>Array.isArray(a[id]))){
      const combined=ids.flatMap(id=>a[id]);
      if(rows(combined,[...all.keys()])===combined)groups=a;
    }
    const original=new Map(days.map((d,i)=>[d.id,i]));
    const slots=order.map((id,i)=>{
      const d=days[original.get(id)], keys=groups[id];
      const date=Number.isFinite(start)?start+i*ms:time(days[i].date);
      const changed=original.get(id)!==i || keys.length!==initial[id].length ||
        keys.some((k,n)=>k!==initial[id][n]);
      return {id,d,keys,date,changed};
    });
    const day=Number.isInteger(s.day)&&slots[s.day]?s.day:0;
    return {start,end,day,order,slots,groups,all,changed:slots.some(v=>v.changed)};
  }
  function message(m) {
    const reasons=[];
    const d=J.data;
    if(m.slots.length && Number.isFinite(m.start) && Number.isFinite(m.end) && m.end-m.start!==(m.slots.length-1)*ms)
      reasons.push('Liczba dni planu różni się od długości pobytu.');
    if(d.start && m.start!==time(d.start)) reasons.push('Nowy termin: sprawdź godziny otwarcia, połączenia i rezerwacje.');
    if(d.lodgings?.length && J.s.hotel!=null && J.s.hotel!==(d.baseHotel??0))
      reasons.push('Inna baza: przelicz dojazdy i ustal nowe miejsca zbiórek.');
    if(m.changed) reasons.push('Zmieniono kolejność. Sprawdź zapisane godziny, miejsca i zależności między dniami.');
    return reasons.length?'<p class="it-warn">'+reasons.join(' ')+'</p>':'';
  }
  function clock(label){
    const m=/^([01]?\d|2[0-3]):([0-5]\d)/.exec(label);
    return m ? +m[1]*60 + +m[2] : null;
  }
  function eventList(slot, index, m) {
    let last=null;
    return '<ol class="it-track">'+slot.keys.map((id,i)=>{
      const ev=m.all.get(id), start=clock(ev.label);
      const collision=last!=null && start!=null && start<last;
      if(start!=null)last=start;
      return `<li><div class="it-row"><strong>${e(ev.label||'Punkt '+(i+1))}</strong>
        ${editing?`<div class="it-actions"><button type="button" aria-label="Przesuń punkt ${i+1} wyżej" data-step="-1" data-pos="${i}" ${i===0?'disabled':''}>↑</button>
        <button type="button" aria-label="Przesuń punkt ${i+1} niżej" data-step="1" data-pos="${i}" ${i===slot.keys.length-1?'disabled':''}>↓</button>
        ${m.slots.length>1?`<select aria-label="Przenieś punkt ${i+1} do innego dnia" data-to="${i}">${m.slots.map((v,j)=>`<option value="${j}" ${j===index?'selected':''}>Dzień ${j+1}</option>`).join('')}</select>`:''}</div>`:''}</div>
        ${collision?'<span class="it-warn">Godzina wcześniejsza niż w poprzednim punkcie.</span>':''}
        <p>${rich(ev.text)}</p></li>`;
    }).join('')+'</ol>';
  }
  function variants(d) {
    const options=items(d.variants).slice();
    if(d.planB) options.unshift({title:'Plan B',items:[d.planB]});
    return options.map(v=>`<aside class="it-option"><strong>${e(v.title || 'Wariant')}</strong>${items(v.items).map(x=>'<p>'+rich(x)+'</p>').join('')}</aside>`).join('');
  }
  function dayMap(d){
    const places=items(J.data.places).filter(p=>items(d.maps).includes(p.name));
    if(!places.length)return '';
    return `<div class="it-places"><b>Na mapie</b>${places.map(p=>J.link('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.query||p.name),p.name)).join('')}</div>`;
  }
  function itinerary(m) {
    if(!m.slots.length) return '<p class="card">Plan dni do ustalenia.</p>';
    const dates=m.slots.map(({date},i)=>Number.isFinite(date)?short.format(date):'Dzień '+(i+1));
    return message(m)+`<div class="it-strip" aria-label="Wybór dnia">${m.slots.map((slot,i)=>`<button type="button" ${editing?'draggable="true"':''} data-day="${i}" aria-pressed="${m.day===i}" title="${e(slot.d.title)}">${e(dates[i])}</button>`).join('')}</div>
      <div class="it-tools it-row">
        <div class="it-stepper">
          <button type="button" data-next="-1" ${!m.day?'disabled':''} aria-label="Poprzedni dzień">← <span>Poprzedni</span></button>
          <b aria-live="polite">Dzień ${m.day+1} z ${m.slots.length}</b>
          <button type="button" data-next="1" ${m.day===m.slots.length-1?'disabled':''} aria-label="Następny dzień"><span>Następny</span> →</button>
        </div>
        ${J.data.public?'':`<button type="button" data-edit aria-pressed="${editing}">${editing?'Zakończ edycję':'Edytuj kolejność'}</button>`}
      </div>
      ${editing?`<div class="it-row it-actions"><button type="button" data-swap="-1" ${!m.day?'disabled':''}>← Zamień z poprzednim dniem</button>
      <button type="button" data-swap="1" ${m.day===m.slots.length-1?'disabled':''}>Zamień z następnym dniem →</button>
      ${m.changed?'<button type="button" data-restore>Przywróć kolejność</button>':''}</div>`:''}
      ${m.slots.map((slot,i)=>`<article class="card it-day" ${i===m.day?'':'hidden'}>
        <span class="muted">Dzień ${i+1}${Number.isFinite(slot.date)?' · '+e(long.format(slot.date)):''}</span>
        <h2>${e(slot.d.title)}</h2>
        ${slot.keys.length?eventList(slot,i,m):'<p class="muted">Bez zaplanowanych punktów.</p>'}
        ${variants(slot.d)}${dayMap(slot.d)}</article>`).join('')}`;
  }
  function bindItinerary(m) {
    const node=byId('itinerary');
    if(!node || !m.slots.length)return;
    const slot=m.slots[m.day];
    let touch=null;
    node.ontouchstart=ev=>{
      touch=ev.touches.length===1 && ev.target.closest('.it-day') && !ev.target.closest('button,a,select')
        ? ev.touches[0] : null;
    };
    node.ontouchend=ev=>{
      if(!touch || ev.changedTouches.length!==1)return;
      const x=ev.changedTouches[0].clientX-touch.clientX, y=ev.changedTouches[0].clientY-touch.clientY;
      touch=null;
      const day=m.day-Math.sign(x);
      if(m.slots[day] && Math.abs(x)>Math.max(60,Math.abs(y)*2))J.update({day});
    };
    node.ontouchcancel=()=>touch=null;
    function swap(a,b) {
      if(!m.slots[a] || !m.slots[b] || a===b)return;
      const dayOrder=m.order.slice();
      [dayOrder[a],dayOrder[b]]=[dayOrder[b],dayOrder[a]];
      J.update({dayOrder,day:b});
    }
    requestAnimationFrame(()=>{
      const selected=node.querySelector('[data-day][aria-pressed=true]');
      if(!selected || !selected.offsetWidth)return;
      const strip=selected.parentNode;
      strip.scrollLeft+=selected.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-selected.offsetWidth)/2;
    });
    node.onclick=ev=>{
      const btn=ev.target.closest('button');
      if(!btn)return;
      const keyboard=ev.detail===0;
      const x=btn.dataset;
      if('day' in x)J.update({day:+x.day});
      else if('next' in x)J.update({day:m.day+Number(x.next)});
      else if(J.data.public)return;
      else if('edit' in x){
        editing=!editing;
        J.mount('itinerary',itinerary(m));
        bindItinerary(m);
        node.querySelector('[data-edit]').focus({preventScroll:true});
        return;
      }
      else if(!editing)return;
      else if('swap' in x)swap(m.day,m.day+Number(x.swap));
      else if('step' in x) {
        const a=Number(x.pos), b=a+Number(x.step), row=slot.keys.slice();
        if(!row[a] || !row[b])return;
        [row[a],row[b]]=[row[b],row[a]];
        J.update({activityOrder:{...m.groups,[slot.id]:row}});
      } else if('restore' in x)J.update({dayOrder:null,activityOrder:null});
      if(keyboard){
        const next=node.querySelector('[data-next="'+x.next+'"]:enabled');
        (next||node.querySelector('[data-day][aria-pressed=true]'))?.focus({preventScroll:true});
      }
    };
    node.onchange=ev=>{
      if(!editing || !ev.target.matches('[data-to]') || J.data.public)return;
      const dst=+ev.target.value, id=m.slots[dst]?.id;
      if(id===slot.id || id==null)return;
      const from=slot.keys.slice(), [moved]=from.splice(+ev.target.dataset.to,1);
      const activityOrder={...m.groups,[slot.id]:from,[id]:[...m.groups[id],moved]};
      J.update({activityOrder,day:dst});
    };
    let drag;
    node.ondragstart=ev=>{
      const button=ev.target.closest('[data-day]');
      if(!editing || !button || J.data.public)return;
      drag=+button.dataset.day;
      ev.dataTransfer.setData('text/plain',String(drag));
    };
    node.ondragend=()=>drag=null;
    node.ondragover=ev=>{if(drag!=null && ev.target.closest('[data-day]'))ev.preventDefault()};
    node.ondrop=ev=>{
      const dest=ev.target.closest('[data-day]');
      if(drag==null || !dest)return;
      ev.preventDefault(); swap(drag,+dest.dataset.day);drag=null;
    };

  }
  function cards(list){
    return list.filter(r=>items(r.items).length).map(r=>`<section class="card"><h2>${e(r.title)}</h2>${r.items.map(x=>'<p>'+rich(x)+'</p>').join('')}</section>`).join('');
  }
  function guideView(m,sections){
    const groups=[...new Set(sections.map(x=>x.group||'Inne'))];
    if(!groups.includes(topic))topic='';
    const filters=groups.length>1?`<div class="it-tools it-row" aria-label="Grupy informacji">${['',...groups].map((v,i)=>`<button type="button" data-topic="${i}" aria-pressed="${v===topic}">${e(v||'Wszystkie')}</button>`).join('')}</div>`:'';
    const html=groups.map(v=>`<div class="it-group" ${topic && topic!==v?'hidden':''}><h3>${e(v)}</h3><div class="it-grid">${cards(sections.filter(x=>(x.group||'Inne')===v))}</div></div>`).join('');
    J.mount('guide',message(m)+filters+(html||'<p class="card">Informacje praktyczne do uzupełnienia.</p>'));
    const node=byId('guide');
    if(node)node.onclick=ev=>{
      const button=ev.target.closest('[data-topic]');
      if(!button)return;
      const i=button.dataset.topic;
      topic=groups[+i-1]||'';
      guideView(m,sections);
      node.querySelector('[data-topic="'+i+'"]')?.focus({preventScroll:true});
    };
  }
  function packing(sections){
    const checked=J.s.checked||{}, all=[];
    const blocks=Object.entries(J.data.checklists||{}).map(([title,tasks])=>
      `<section class="card it-tasks" ${onlyMissing && items(tasks).every(x=>checked[x]===true)?'hidden':''}><h2>${e(title)}</h2>${items(tasks).map(task=>{
        const i=all.push(task)-1;
        return `<label class="it-task" ${onlyMissing&&checked[task]===true?'hidden':''}><input type="checkbox" data-task="${i}" ${checked[task]===true?'checked':''}><span>${e(task)}</span></label>`;
      }).join('')}</section>`).join('');
    const count=all.filter(task=>checked[task]===true).length;
    const progress=all.length?`<div class="card it-progress"><b>Gotowe: ${count} / ${all.length}</b><progress aria-label="Pakowanie" value="${count}" max="${all.length}"></progress>
      <label class="it-filter"><input type="checkbox" id="it-missing" ${onlyMissing?'checked':''}> Tylko brakujące</label></div>`:'';
    const done=onlyMissing && all.length && count===all.length ? '<p class="it-filter" role="status">Wszystko gotowe.</p>':'';
    J.mount('packing',progress+done+'<div class="it-grid">'+blocks+'<div class="it-notes" '+(onlyMissing?'hidden':'')+'>'+cards(sections)+'</div></div>');
    const node=byId('packing');
    if(node)node.onchange=ev=>{
      if(ev.target.id==='it-missing'){
        onlyMissing=ev.target.checked;
        packing(sections);
        byId('it-missing')?.focus({preventScroll:true});
        return;
      }
      if(!ev.target.matches('[data-task]'))return;
      const i=+ev.target.dataset.task, key=all[i];
      J.update({checked:{...checked,[key]:ev.target.checked}});
      const visible=[...node.querySelectorAll('.it-task:not([hidden]) input')];
      const next=visible.find(v=>+v.dataset.task>=i)||visible.at(-1)||byId('it-missing');
      next?.focus({preventScroll:true});
      if(next && (next.getBoundingClientRect().top<80 || next.getBoundingClientRect().bottom>innerHeight-85))next.scrollIntoView({block:'nearest'});
    };
  }
  function sources(){
    const refs=items(J.data.sources);
    if(!refs.length){J.mount('sources','<p class="card">Nie dodano jeszcze źródeł.</p>');return}
    const search=byId('it-find')?.value||'';
    const html=refs.map(r=>{
      const status=r.status||(r.checked?'Data odczytu':'Brak weryfikacji');
      let host='';
      try{host=new URL(r.url).hostname.replace(/^www\./,'')}catch{}
      return `<div class="it-ref"><div>${J.link(r.url,r.title||host)}<div class="muted">${e(host)}</div></div><div>${e(status)}${r.checked?' · '+e(r.checked):''}</div></div>`;
    }).join('');
    J.mount('sources',`<section class="card"><input id="it-find" aria-label="Filtruj źródła" placeholder="Szukaj po nazwie, stronie, statusie lub dacie" type="search" value="${e(search)}"><div aria-live="polite" class="muted" id="it-found"></div>${html}</section>`);
    const field=byId('it-find');
    if(!field)return;
    field.oninput=()=>{
      const q=field.value.toLocaleLowerCase('pl').trim();
      let count=0;
      byId('sources').querySelectorAll('.it-ref').forEach(el=>{
        el.hidden=!el.textContent.toLocaleLowerCase('pl').includes(q);
        if(!el.hidden) count++;
      });
      byId('it-found').textContent='Widoczne źródła: '+count+' / '+refs.length;
    };
    field.oninput();
  }
  J.onRender(()=>{
    if(J.data.public || J.s.page!=='itinerary')editing=false;
    const m=model(), sections=items(J.data.sections);
    J.mount('itinerary',itinerary(m));
    bindItinerary(m);
    const pack=r=>r.id==='packing'||r.group==='Pakowanie';
    const guide=sections.filter(r=>!pack(r)&&r.id!=='quote');
    guideView(m,guide.filter(r=>items(r.items).length));
    packing(sections.filter(pack));
    sources();
  });
})();

/* Self-contained, north-up map. Separate local frames avoid interpolating
   across gaps in offline tiles. Markers stay in screen pixels when zooming. */
(() => {
  const J = window.J, e = v => J.e(String(v ?? ''));
  let observer, previous, previousAtlas, mode = 'town', lifts = true, prices = true;
  const cameras = new Map(), number = Number.isFinite;
  const valid = h => number(h.lat) && number(h.lon) && Math.abs(h.lat) <= 90 && Math.abs(h.lon) <= 180;
  const search = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  const position = h => valid(h) ? h.lat + ',' + h.lon : h.query || [h.name,h.address,h.town].filter(Boolean).join(', ');
  const colour = v => /^#[0-9a-f]{3,8}$/i.test(v) ? v : 'none';
  function project(h, atlas) {
    const [ox,oy] = atlas.origin || [0,0], n = 2 ** (atlas.zoom ?? 14), size = atlas.extent || 1024;
    const rad = Math.max(-85.05,Math.min(85.05,h.lat)) * Math.PI / 180;
    return {
      x: (n * (h.lon + 180) / 360 - ox) * size,
      y: (n * (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 - oy) * size
    };
  }
  function paths(atlas) {
    return (atlas.paths || []).map(p => {
      if (!/^[\d\s.,MmLlVvHhCcQqSsTtAaZzEe+-]+$/.test(p.d)) return '';
      return '<path d="' + p.d + '" fill="' + colour(p.fill) + '" stroke="' + colour(p.stroke)
        + '" stroke-width="' + (Number(p.width) || 0) + '"/>';
    }).join('');
  }
  function mountFrame(frame, hotels, atlas, focus, overview) {
    const svg = frame.querySelector('svg'), layer = frame.querySelector('.jm-points');
    const xs=hotels.map(p=>p.x), ys=hotels.map(p=>p.y);
    const x0=Math.min(...xs), y0=Math.min(...ys), x1=Math.max(...xs), y1=Math.max(...ys);
    const cx=(x0+x1)/2, cy=(y0+y1)/2;
    const key=hotels.map(p=>p.id).join('-') + (overview?'all':'town');
    const cam=cameras.get(key) || {x:cx,y:cy,z:1};
    cameras.set(key,cam);
    let scale, w, h, drag;
    const tags = [];
    function add(label,x,y,id) {
      const pin = document.createElement(id == null ? 'span' : 'button');
      if (id == null) {
        pin.className = 'jm-lift';
      } else {
        const marker = J.data.lodgings[id];
        pin.className = 'jm-pin';
        pin.dataset.hotel = id;
        pin.setAttribute('aria-pressed',String(id === focus));
        pin.title = marker.name;
        pin.setAttribute('aria-label', marker.name + ' · ' + label);
        pin.onclick = () => {mode='town'; J.focusHotel(id)};
        pin.onfocus = () => {
          if(pin.hidden || !scale) return;
          const dx=Math.abs((x-cam.x)*scale), dy=Math.abs((y-cam.y)*scale);
          if(dx > w/2 - pin.offsetWidth/2 || dy>h/2-16){cam.x=x;cam.y=y;paint()}
        };
      }
      pin.textContent = label;
      layer.append(pin); tags.push({pin,x,y,id});
    }
    if (!overview && lifts) for (const [label,x,y] of atlas.lifts || []) add(label,x,y);
    for(const {id,x,y} of hotels){
      const amount=J.stayEUR(id);
      const price=number(amount) && prices && !overview ? ' · '+(J.stayPartial(id)?'od ':'')+Math.round(amount).toLocaleString('pl-PL')+' €' : '';
      add(String(id+1)+price,x,y,id);
    }
    function paint(){
      w=frame.clientWidth;h=frame.clientHeight;
      if(!w||!h) return;
      scale=Math.min(Math.max(50,w-116)/Math.max(x1-x0,220),Math.max(30,h-70)/Math.max(y1-y0,120),1.25)*cam.z;
      const vw=w/scale,vh=h/scale;
      cam.x=Math.max(x0-vw*.34,Math.min(x1+vw*.34,cam.x));
      cam.y=Math.max(y0-vh*.34,Math.min(y1+vh*.34,cam.y));
      svg.setAttribute('viewBox',[cam.x-vw/2,cam.y-vh/2,vw,vh].join(' '));
      for(const {pin,x,y} of tags){
        const left=w/2+(x-cam.x)*scale,top=h/2+(y-cam.y)*scale;
        pin.hidden=left<0||left>w||top<0||top>h;
        pin.style.left=left+'px';pin.style.top=top+'px';
      }
    }
    frame.jmPaint=paint;
    observer?.observe(frame);paint();
    if(overview) return;
    function zoom(factor, offsetX=0, offsetY=0){
      const old=cam.z;
      cam.z=Math.max(.65,Math.min(8,old*factor));
      if(scale){cam.x+=offsetX/scale*(1-old/cam.z);cam.y+=offsetY/scale*(1-old/cam.z)}
      paint()
    }
    frame.parentNode.querySelector('[data-zoom="in"]').onclick=()=>zoom(1.45);
    frame.parentNode.querySelector('[data-zoom="out"]').onclick=()=>zoom(1/1.45);
    frame.parentNode.querySelector('[data-zoom="home"]').onclick=()=>{Object.assign(cam,{x:cx,y:cy,z:1});paint()};
    frame.onwheel=ev=>{
      if(!ev.ctrlKey&&!ev.metaKey)return;
      ev.preventDefault();const box=frame.getBoundingClientRect();
      zoom(ev.deltaY>0?.83:1.2,ev.clientX-box.left-w/2,ev.clientY-box.top-h/2)
    };
    frame.onpointerdown=ev=>{
      if(!ev.isPrimary||ev.button!==0||ev.target.closest('button'))return;
      drag={x:ev.clientX,y:ev.clientY,cx:cam.x,cy:cam.y};
      frame.setPointerCapture(ev.pointerId)
    };
    frame.onpointermove=ev=>{
      if(!drag||!ev.isPrimary||!scale)return;
      cam.x=drag.cx-(ev.clientX-drag.x)/scale;cam.y=drag.cy-(ev.clientY-drag.y)/scale;paint()
    };
    frame.onlostpointercapture=()=>{drag=null};
    frame.onkeydown=ev=>{
      if(!scale)return;
      if(ev.key==='+'||ev.key==='=')zoom(1.45);
      else if(ev.key==='-')zoom(1/1.45);
      else if(ev.key.startsWith('Arrow')){
        cam.x+=((ev.key==='ArrowRight')-(ev.key==='ArrowLeft'))*48/scale;
        cam.y+=((ev.key==='ArrowDown')-(ev.key==='ArrowUp'))*48/scale;paint()
      }else return;
      ev.preventDefault()
    }
  }
  function render(){
    const root=document.getElementById('map'); if(!root)return;
    observer?.disconnect();
    observer=window.ResizeObserver?new ResizeObserver(entries=>entries.forEach(t=>t.target.jmPaint())):null;
    const all=J.data.lodgings||[], visible = J.visibleHotels?.() ?? all.map((_,i)=>i);
    const atlas=J.data.atlas||{}, groups=new Map();
    for(const id of visible){
      const h=all[id];if(!h||!valid(h))continue;
      const town=h.town||'Okolica';
      if(!groups.has(town))groups.set(town,[]);
      groups.get(town).push({...project(h,atlas),id});
    }
    const names=Array.from(groups.keys());
    const focus=[J.s.focus,J.s.hotel,...visible].find(i=>visible.includes(i) && valid(all[i]));
    const hotel=all[focus];
    if(previous!==focus || previousAtlas!==J.data.atlas){mode='town';cameras.clear()}
    previousAtlas=J.data.atlas;
    previous=focus;
    const overview=mode==='all' && names.length>1, active=hotel?.town||'Okolica';
    const pathsSVG=paths(atlas);
    const chip=(i,label,on)=>'<button data-region="'+i+'" aria-pressed="'+on+'">'+e(label)+'</button>';
    const toolbar=names.length>1?'<div class="jm-tools">'+chip(-1,'Wszystkie',overview)
      +names.map((n,k)=>chip(k,n,!overview&&active===n)).join('')+'</div>':'';
    const selected=overview?names:names.filter(t=>t===active);
    const frames=selected.map(t=>(overview?'<b class="jm-caption">'+e(t)+'</b>':'')
      +'<div class="jm-frame'+(overview?' jm-overview':'')+(pathsSVG?'':' jm-grid')+'" '+(overview?'':'tabindex="0"')+' role="group" aria-label="Mapa: '+e(t)+'">'
      +'<svg aria-hidden="true">'+pathsSVG+'</svg><div class="jm-points"></div></div>').join('');
    const controls='<div class="jm-tools"><button data-zoom="out" aria-label="Oddal mapę">−</button><button data-zoom="in" aria-label="Przybliż mapę">+</button><button data-zoom="home">Wyśrodkuj</button>'
      +(atlas.lifts?.length?'<button data-toggle="lift" aria-pressed="'+lifts+'">Wyciągi</button>':'')
      +'<button data-toggle="price" aria-pressed="'+prices+'">Ceny €</button></div>';
    let detail='';
    if(hotel){
      const img=hotel.photos?.[0], price=J.stayEUR(focus);
      detail='<div class="jm-info">'+(/^data:image\/(?:png|webp|jpeg|avif);base64,[A-Za-z0-9+/=]+$/.test(img)?'<img alt="" src="'+img+'">':'')
        +'<div><b>'+e(focus+1)+' · '+e(hotel.name)+'</b><br>'+e(hotel.lift || hotel.address)
        +'<br>'+(number(price)?(J.stayPartial(focus)?'od ':'')+e(price.toLocaleString('pl-PL'))+' € / grupa'+(J.stayPartial(focus)?' · bez podatku':''):'Brak wyceny')+'</div></div>'
        +'<div class="jm-tools"><button data-open>Karta noclegu</button>'+J.link(search(position(hotel)),'Google Maps ↗')+'</div>';
    }
    const unmapped=visible.filter(i=>all[i]&&!valid(all[i])).map(i=>all[i]);
    const links=[...unmapped,...(J.data.places||[])];
    const credits=pathsSVG?J.link('https://openfreemap.org/','OpenFreeMap')+' · '+J.link('https://openmaptiles.org/','© OpenMapTiles')+' · '+J.link('https://www.openstreetmap.org/copyright','© OpenStreetMap'):'Schemat punktów bez podkładu';
    J.mount('map','<div class="card jm-panel"><h2>Mapa okolicy</h2>'+toolbar+(hotel?frames+(overview?'':controls)+detail
      +'<div class="jm-note">↑ Północ · '+(overview?'Osobne kadry w różnych skalach. ':'')+'Numery obiektów · bez pomiaru dojścia. '+credits+'</div>'
      :'<p class="muted">Brak punktów z podaną lokalizacją.</p>')
      +(links.length?'<details><summary>Adresy i miejsca ('+links.length+')</summary>'+links.map(p=>'<p>'+J.link(search(position(p)),String(p.name||p.query)+' ↗')+'<br>'+e(p.query||p.address)+'</p>').join('')+'</details>':'')+'</div>');
    root.querySelectorAll('.jm-frame').forEach((frame,k)=>mountFrame(frame,groups.get(selected[k]),atlas,focus,overview));
    root.querySelectorAll('[data-region]').forEach(b=>b.onclick=()=>{
      const k=+b.dataset.region;
      if(k<0){mode='all';render()}else{mode='town';J.focusHotel(groups.get(names[k])[0].id)}
    });
    root.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>{
      if(b.dataset.toggle==='lift')lifts=!lifts;else prices=!prices;
      render()
    });
    const open=root.querySelector('[data-open]');if(open)open.onclick=()=>J.showHotel(focus)
  }
  for(const name of ['mouseover','focusin','mouseout','focusout'])document.addEventListener(name,ev=>{
    const card=ev.target.closest?.('[data-stay-card]');if(!card)return;
    const pin=document.getElementById('map')?.querySelector('[data-hotel="'+Number(card.dataset.stayCard)+'"]');
    pin?.classList.toggle('jm-hover',name==='mouseover'||name==='focusin')
  });
  J.onRender(render);
})();

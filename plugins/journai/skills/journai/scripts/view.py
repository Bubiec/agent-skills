from html import escape
from datetime import date
from urllib.parse import quote
import re

def e(v):
    return escape(str(v))

def render(t, lines):
    sources = {r['id']:r for r in t['sources']}
    def link(m):
        r=sources.get(m[1])
        return f'<a class="ref" target="_blank" rel="noopener" title="{e(r["title"])}" href="{e(r["url"])}">{e(m[1])} ↗</a>' if r else m[0]
    def rich(v):
        return re.sub(r"\[([a-zA-Z0-9]+)\]",link,e(v))
    def card(title,body,cls=""):
        return f'<section class="{cls}"><h2>{e(title)}</h2>{body}</section>'
    def places(names=None):
        return ''.join(f'<a class="pin" href="https://www.google.com/maps/search/?api=1&amp;query={quote(p["query"],safe="")}" target="_blank" rel="noopener"><svg><use href="#pin"/></svg>{e(p["name"])} <span>↗</span></a>' for p in t.get('places',[]) if names is None or p["name"] in names)
    cover=t.get('cover',{})
    months='stycznia lutego marca kwietnia maja czerwca lipca sierpnia września października listopada grudnia'.split()
    def fmt(d):
        return f'{d.day} {months[d.month-1]} {d.year}'
    period='Termin otwarty'
    if t['start'] and t['end']:
        a,b=[date.fromisoformat(t[k]) for k in ('start','end')]
        period=fmt(b) if a==b else (str(a.day) if a.strftime('%Y%m')==b.strftime('%Y%m') else fmt(a))+'–'+fmt(b)
    stats=[period]
    if t['people']: stats.append(str(t['people'])+' os.')
    if cover.get('subtitle'):stats.append(cover['subtitle'])
    tabs={}
    selectors=days=''
    for i,r in enumerate(t['days']):
        d=date.fromisoformat(r['date']) if r.get('date') else None
        short='Pon Wt Śr Czw Pt Sob Niedz'.split()[d.weekday()] if d else 'Dzień'
        label=d.strftime('%d.%m') if d else i+1
        selectors+=f'<button aria-pressed="{str(i==0).lower()}"><small>{short}</small>{label}</button>'
        rows=''
        labels=r.get('labels',[])
        for j,item in enumerate(r['items']):
            tag=labels[j] if j<len(labels) else ''
            rows+=f'<div class="step"><b>{e(tag)}</b><div>{rich(item)}</div></div>'
        maps=places(r.get('maps',[]))
        side=card('Na mapie',maps,'pins') if maps else ''
        if cover.get('notice'):
            side+=card(cover['notice'],rich(cover.get('note','')),'note')
        days+=f'<article><section><small>Dzień {i+1:02} &nbsp; / &nbsp; {fmt(d) if d else "Termin otwarty"}</small><h2>{e(r["title"])}</h2>{rows}</section><aside>{side}</aside></article>'
    if days:
        tabs['Plan dnia']=f'<div class="strip">{selectors}</div>'+days
    for r in t['sections']:
        if r['items']:
            group=r.get('group') or ('Pakowanie' if r['id']=='packing' else 'Organizacja')
            tabs[group]=tabs.get(group,'')+card(r['title'],''.join('<p>'+rich(v)+'</p>' for v in r['items']))
    if t.get('calculator') or lines:
        tabs['Budżet']='<div id="slot"></div>'+tabs.get('Budżet','')+card('Koszty bazowe',''.join(f'<p>{e(line)}</p>' for line in lines))
    if t.get('checklists'):
        tasks='<section class="progress"><b></b><progress></progress></section>'
        for title,items in t['checklists'].items():
            tasks+=card(title,''.join(f'<label><input type="checkbox"><span>{e(v)}</span></label>' for v in items),'checks')
        tabs['Pakowanie']=tasks+tabs.get('Pakowanie','')
    if places():tabs['Mapa']=card('Otwórz w Mapach Google',places(),'pins')
    if sources:tabs['Źródła']='<footer></footer>'
    nav=panels=''
    for i,(k,v) in enumerate(tabs.items()):
        nav+=f'<button aria-pressed="{str(i==0).lower()}">{e(k)}</button>'
        panels+=f'<div class="panel"><h2 class="print">{e(k)}</h2>{v}</div>'
    return dict(REGION=e(cover.get('region','Przewodnik podróży')),HEAD=e(cover.get('headline',t['title'])),SCENE='alps' if cover.get('mountains') else 'plain',STATS=''.join(f'<span>{e(v)}</span>' for v in stats),NAV=nav,PANELS=panels,STATUS=e(t['status']))

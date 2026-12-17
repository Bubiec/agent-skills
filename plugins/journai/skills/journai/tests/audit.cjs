// node tests/audit.cjs <guide.html> ...   (playwright-core + @sparticuz/chromium or CHROMIUM_PATH)
const {chromium} = require('playwright-core');
const {pathToFileURL} = require('node:url');
const {resolve} = require('node:path');
const {statSync} = require('node:fs');
const assert = require('node:assert/strict');

const widths = [320,375,430,768,1280,1920,3440,5120];
const check = (v, message) => {if (!v) throw new Error(message)};
const frames = page => page.evaluate(() => new Promise(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));

async function roundtrip(page) {
    // Intercept the in-memory file payload before any download. Never send data to a service.
    return page.evaluate(async () => {
        const j=window.J;
        if (j.data.public) return true;
        const accept=window.confirm, open=HTMLAnchorElement.prototype.click, url=URL.createObjectURL;
        let body;
        try {
            window.confirm=()=>true;
            HTMLAnchorElement.prototype.click=()=>{};
            URL.createObjectURL=blob=>{body=blob;return 'blob:local-audit'};
            j.saveJSON();
            const original=JSON.stringify(j.s);
            const json=await body.text();
            if (j.terms().length>1) j.update({term:(j.s.term+1)%j.terms().length});
            await j.loadJSON(new File([json],'state.json',{type:'application/json'}));
            if (original!==JSON.stringify(j.s)) return false;
            body=null;
            j.saveHTML(true);
            const doc=new DOMParser().parseFromString(await body.text(),'text/html');
            const group=JSON.parse(doc.getElementById('trip').textContent);
            return group.public===true && !Object.keys(group.state.offers||{}).length
                && !group.lodgings.some(h=>h.email || h.ask || h.draft)
                && !group.state.members.some(m=>m.paid || m.partner);
        } finally {
            window.confirm=accept;
            HTMLAnchorElement.prototype.click=open;
            URL.createObjectURL=url;
        }
    });
}

async function audit(page, file) {
    const errors = [];
    const onError = e => errors.push('JS: '+e.message);
    const onRequest = r => {if (/^https?:/.test(r.url())) errors.push('offline dependency: '+r.resourceType())};
    page.on('pageerror', onError);
    page.on('request', onRequest);
    try {
        await page.goto(pathToFileURL(resolve(file)).href);
        await frames(page);
        const stats = await page.evaluate(() => {
            const j = window.J;
            if (!j || !j.data || !j.s || !j.update || !j.calculate) return null;
            return {terms:j.terms().length, days:j.data.days.length, people:j.data.people,
                photos:j.data.lodgings?.some(h => h.photos?.length), hotels:j.data.lodgings?.length,
                nav: [...new Set([...document.querySelectorAll('button[data-page]')].map(b=>b.dataset.page))]};
        });
        check(stats, 'Missing runtime: '+errors.join('; '));
        check(stats.nav.length, 'No page controls: '+errors.join('; '));
        let flows = 0;
        const overflow = new Set();
        for (const width of widths) {
            await page.setViewportSize({width,height:900});
            await frames(page);
            for (const id of stats.nav) {
                const visible = page.locator('button[data-page="'+id+'"]:visible').first();
                if (!await visible.count()) await page.locator('#openMore:visible').click({timeout:2000});
                check(await visible.count(),width+'px: unreachable '+id);
                await visible.click({timeout:2000});
                check(await page.locator('#'+(id==='stays'?'lodging':id)+':visible').count(),width+'px: page did not open: '+id);
                ++flows;
                const info = await page.evaluate(() => ({
                    overflow:document.documentElement.scrollWidth-innerWidth,
                    badNumber:/\b(NaN|Infinity|undefined)\b/.test(document.body.innerText),
                    broken:[...document.images].filter(el=>el.offsetWidth && el.complete && !el.naturalWidth).length
                }));
                if (info.overflow>1) overflow.add(width+'px:'+id+'(+'+info.overflow+')');
                if (info.badNumber) errors.push(width+'px:'+id+' invalid number/literal');
                if (info.broken) errors.push(width+'px:'+id+' broken images');
            }
        }
        check(flows===widths.length*stats.nav.length,'untested sections');
        if (overflow.size) errors.push('width overflow: '+[...overflow].join(', '));
        await page.setViewportSize({width:1280,height:900});
        await page.reload();
        await frames(page);
        const consistency=await page.evaluate(()=>{
            const j=window.J, d=j.data, s=j.s;
            const grid=document.querySelectorAll('#offers [data-period]');
            const terms=j.terms();
            const mismatch=Array.from(grid).some(b=>!terms[b.dataset.period]||!d.lodgings[b.dataset.i]);
            const rail=d.costs.find(k=>k.id==='rail'&&k.unit*k.qty>0&&k.currency==='PLN');
            const money=document.querySelector('#budget').textContent;
            const rows=document.querySelectorAll('.jo-term');
            return {offers:grid.length===(!d.public?terms.length*d.lodgings.length:0)&&!mismatch,
                rail:!rail||money.includes(rail.label),
                overview:s.hotel<0||terms.length===1||rows.length===terms.length&&
                    document.querySelector('.jo-term[aria-pressed=true]')?.dataset.term===String(s.term)};
        });
        for(const [key,ok] of Object.entries(consistency))check(ok,'inconsistent '+key);
        if (stats.photos) {
            const count=await page.evaluate(async () => {
                const images=[...document.querySelectorAll('#stays .st-gallery img')];
                await Promise.all(images.map(i=>{i.loading='eager';return i.decode()}));
                return images.length;
            });
            check(count>0,'Missing offline photos');
        }
        const scenario = await page.evaluate(() => {
            const j=window.J, first=j.s.term;
            const snapshot=()=>({
                dayLabel:document.querySelector('#itinerary .it-day .muted')?.textContent,
                term:j.s.term, car:j.s.cars, rate:j.s.rate,
                money:j.calculate()
            });
            const before=snapshot(), versions=[before];
            const next=(first+1)%j.terms().length;
            if (next!==first) {
                document.querySelector('#term').click();
                document.querySelector('#termList [data-when="'+next+'"]').click();
                versions.push(snapshot());
            }
            if (j.s.cars>0 && j.s.cars<j.data.people) {
                j.update({cars:j.s.cars+1});
                versions.push(snapshot());
            }
            if (j.data.passRates?.length>1 && Array.isArray(j.s.passes)) {
                const passes=[...j.s.passes], active=j.s.members.findIndex(m=>m.active);
                if (active>=0) {
                    passes[active]=1;
                    j.update({passes});
                    versions.push(snapshot());
                }
            }
            return versions;
        });
        if (stats.terms>1) {
            assert.notEqual(scenario[0].term,scenario[1].term,'term did not change');
            if (stats.days)
                check(scenario[0].dayLabel && scenario[0].dayLabel!==scenario[1].dayLabel,
                    'itinerary did not reflect term');
        }
        for (const {money:m} of scenario) {
            for (const k of ['total','without','passTotal','stay','drive']) {
                check(m[k]===null || (Number.isFinite(m[k]) && m[k]>=0), 'invalid '+k);
            }
            if (m.total!=null) {
                check(m.without!=null && m.passTotal!=null,'incomplete total');
                check(Math.abs(m.total-m.without-m.passTotal)<0.011,'pass costs double-counted or lost');
                if (m.rows?.length) {
                    const sum=m.rows.reduce((a,r)=>a+r.total,0);
                    check(Math.abs(sum-m.total)<0.001,'individual totals differ from group total');
                }
            }
        }
        const expected=scenario.at(-1);
        await page.reload();
        await frames(page);
        const actual=await page.evaluate(()=>({term:J.s.term,cars:J.s.cars,total:J.calculate().total}));
        assert.equal(actual.term,expected.term,'term lost after reload');
        assert.equal(actual.cars,expected.car,'cars lost after reload');
        assert.equal(actual.total,expected.money.total,'total lost after reload');
        check(await roundtrip(page),'JSON import or participant export integrity');
        const dates=await page.evaluate(()=>{
            const j=window.J, first=j.s.term, initial=j.terms(), active=initial[first];
            const ordered=j.sortedDates(), at=ordered.findIndex(x=>x.i===first);
            if(ordered.length>1){
                const backward=at>0, other=ordered[at+(backward?-1:1)];
                document.getElementById(backward?'prevTerm':'nextTerm').click();
                if(j.s.term!==other.i)return 'chronological step';
                document.getElementById(backward?'nextTerm':'prevTerm').click();
                if(j.s.term!==first)return 'reverse step';
            }
            if((j.s.customStarts||[]).length===j.maxCustom)return '';
            const newStart=new Date(Date.parse(ordered.at(-1).start)+7*86400000).toISOString().slice(0,10);
            if(!j.customTerm(newStart))return '';
            document.querySelector('#term').click();
            const field=document.querySelector('#startDate');
            field.value=newStart;
            field.dispatchEvent(new Event('input'));
            document.querySelector('#useDate').click();
            const t=j.terms()[j.s.term];
            if(!t.custom||t.start!==newStart||Date.parse(t.end)-Date.parse(t.start)!==Date.parse(active.end)-Date.parse(active.start))return 'custom interval';
            if(j.data.lodgings.length && j.calculate().stay!==null)return 'stale price';
            if(j.data.passRates && j.s.passes.some((v,i)=>v&&j.s.members[i].active) && j.calculate().passTotal!==null)return 'stale ski rates';
            j.undo();
            if(j.s.term!==first||j.terms().length!==initial.length)return 'undo';
            return '';
        });
        check(!dates,'date controls: '+dates);
        await page.emulateMedia({media:'print'});
        await frames(page);
        check(await page.evaluate(()=>document.body.innerText.trim().length>0),'empty print layout');
        if (stats.days) assert.equal(await page.locator('.it-day:visible').count(), stats.days,'missing days in print');
        check(!errors.length,[...new Set(errors)].join('; '));
        console.log('PASS',file,'widths='+widths.length,'nav clicks='+flows,'variants='+scenario.length);
    } finally {
        await page.emulateMedia({media:'screen'});
        page.off('pageerror',onError);
        page.off('request',onRequest);
    }
}

(async()=>{
    const files=process.argv.slice(2);
    check(files.length, 'Expected one or more local HTML file paths');
    for (const file of files) check(statSync(file).isFile() && /\.html?$/i.test(file),'Expected local HTML');
    const binary=process.env.CHROMIUM_PATH;
    const lambda=binary ? null : require('@sparticuz/chromium');
    const browser=await chromium.launch(binary ? {executablePath:binary} :
        {args:lambda.args,executablePath:await lambda.executablePath()});
    try {
        const page=await browser.newPage();
        await page.context().setOffline(true);
        for (const file of files) {
            try { await audit(page,file); }
            catch(e) { process.exitCode=1; console.error('FAIL',file,e.message.slice(0,1200)); }
        }
    } finally { await browser.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1});

// node tests/starter.cjs /path/to/demo.html - only a generated demo is accepted.
// Chromium downloads live exclusively in Playwright's temporary browser context.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {resolve,dirname,join}=require('node:path');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');

const sample={
    title:'Wyspy Malowane · szlak porcelany',
    start:'2032-02-28', people:3, rate:4, otherPLN:250,
    stays:[{name:'Gospoda przy Rzece',town:'Rzeczna Pusta',eur:300,note:'Dwie noce'},
           {name:'Pokoje Nad Mgłą',town:'Rzeczna Pusta',eur:null}],
    days:[
        {title:'Przeprawa',items:['Poranny prom','Spacer przez ogród'],planB:'Czytelnia'},
        {title:'Pracownia',items:['Warsztaty ceramiki','Zwiedzanie galerii']},
        {title:'Powrót',items:['Przejazd do portu']}
    ],
    tips:['Transfer jest wliczony w szacunek.'],
    packing:['Torba na porcelanę'],
    sources:[{title:'Źródło testowe',url:'https://demo.invalid/plan',checked:'2031-12-31'}]
};
const text=JSON.stringify;

async function main(){
    const file=process.argv[2];
    assert(file,'Expected a local JournAI demo HTML');
    const binary=process.env.CHROMIUM_PATH;
    const runtime=binary?null:require('@sparticuz/chromium');
    const browser=await chromium.launch(binary?{executablePath:binary}:
        {args:runtime.args,executablePath:await runtime.executablePath()});
    const errors=[], downloads=[];
    try {
        const page=await browser.newPage({acceptDownloads:true});
        page.setDefaultTimeout(5000);
        page.on('pageerror',err=>errors.push(err.message));
        page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('external request')});
        page.on('download',d=>downloads.push(d));
        page.on('dialog',d=>d.accept());
        await page.context().setOffline(true);
        async function open(path){await page.goto(pathToFileURL(resolve(path)).href)}
        async function download(selector){
            const [d]=await Promise.all([page.waitForEvent('download'),page.click(selector)]);
            assert.equal(await d.failure(),null);
            return d;
        }
        async function openDownloaded(d){
            // Browsers store a download with a random temporary filename without an extension.
            const tmp=await d.path();
            const copy=join(dirname(tmp),tmp.split(/[\\/]/).at(-1)+'.html');
            await d.saveAs(copy);
            assert.doesNotMatch(readFileSync(copy,'utf8'),/Dolina Świerków|Szyszek|Polana Chrząszcza|journai-fictional-demo/);
            await open(copy);
            assert.equal(await page.textContent('#headline'),sample.title);
            assert.equal(await page.locator('#starter:visible').count(),0);
            assert.deepEqual(errors,[]);
        }
        await open(file);
        assert(await page.evaluate(()=>window.J?.data.demo===true && !window.J.data.public));
        assert.equal(await page.locator('a[href^="http"],a[href^="mailto:"]').count(),0);
        await page.click('#starter summary');
        const answer='#starter textarea:not([readonly])', submit='#starter button.primary';
        assert.match(await page.inputValue('#starter textarea[readonly]'),/otherPLN/);
        const cases=[
            ['{',/format|JSON/],
            [text({...sample,start:'2031-02-29'}),/start/],
            [text({...sample,start:'2032-11-31'}),/start/],
            [text({...sample,people:1.5}),/people/],
            [text({...sample,days:[]}),/days/],
            [text({...sample,sources:[{...sample.sources[0],checked:'2031-02-29'}]}),/checked/],
            [text({...sample,sources:[{...sample.sources[0],url:'http://demo.invalid/'}]}),/url|HTTPS/]
        ];
        for(const [json,reason] of cases){
            await page.fill(answer,json);
            await page.click(submit);
            assert.match(await page.textContent('#starter [role=status]'),reason);
            assert.equal(downloads.length,0);
        }
        await page.fill(answer,text(sample));
        const result=await download(submit);
        assert.equal(result.suggestedFilename(),'JournAI-plan-'+sample.start+'.html');
        await openDownloaded(result);
        const data=await page.evaluate(()=>J.data);
        assert(data.lite && !data.demo);
        assert.equal(data.days.length,3);
        assert.equal(data.days[1].date,'2032-02-29');
        assert.equal(data.end,'2032-03-01');
        assert.equal(data.sources[0].url,sample.sources[0].url);
        assert.equal(await page.evaluate(()=>J.calculate().total),1950);
        await page.click('button[data-page=itinerary]');
        assert.match(await page.innerText('#itinerary'),/Czytelnia/);
        await page.click('button[data-page=stays]');
        await page.click('[data-stay=choose][data-i="1"]');
        assert.equal(await page.evaluate(()=>J.calculate().total),null);
        await page.click('[data-stay=choose][data-i="0"]');
        await page.click('button[data-page=packing]');
        await page.check('[data-task="0"]');
        await page.click('#manage');
        const json=await download('#jsonFile');
        const saved=JSON.parse(readFileSync(await json.path(),'utf8'));
        assert.equal(saved.state.checked[sample.packing[0]],true);
        assert.equal(saved.id,data.id);
        await page.click('#manage');
        await openDownloaded(await download('#ownerFile'));
        assert.equal(await page.evaluate(()=>Object.values(J.s.checked)[0]),true);
        await page.click('#manage');
        await openDownloaded(await download('#groupFile'));
        assert.equal(await page.evaluate(()=>J.data.public),true);
        assert.deepEqual(await page.evaluate(()=>J.s.checked),{});
        assert.equal(await page.evaluate(()=>J.calculate().total),1950);
        assert.deepEqual(errors,[]);
        console.log('PASS starter: '+cases.length+' invalid inputs, offline plan, budget, JSON, owner and group HTML');
    } finally { await browser.close(); }
}
main().catch(e=>{console.error(e.message.slice(0,600),e.stack?.split('\n').at(-1));process.exitCode=1});

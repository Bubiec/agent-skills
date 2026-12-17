// node tests/portability.cjs <demo.html> - exercise the actual browser download and file import.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {resolve,dirname,join}=require('node:path');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');

async function main(){
  const file=process.argv[2];
  assert(file,'Expected a generated demo HTML');
  const binary=process.env.CHROMIUM_PATH;
  const runtime=binary?null:require('@sparticuz/chromium');
  const browser=await chromium.launch(binary?{executablePath:binary}:
    {args:runtime.args,executablePath:await runtime.executablePath()});
  const errors=[],prompts=[];
  let accept=false;
  try{
    const page=await browser.newPage({acceptDownloads:true});
    page.setDefaultTimeout(5000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('external request')});
    page.on('dialog',dlg=>{prompts.push(dlg.message());return accept?dlg.accept():dlg.dismiss()});
    await page.context().setOffline(true);
    const open=path=>page.goto(pathToFileURL(resolve(path)).href);
    const state=()=>page.evaluate(()=>J.s);
    const load=data=>page.evaluate(doc=>J.loadJSON(new File([JSON.stringify(doc)],'import.json')),data);
    async function download(method){
      const [d]=await Promise.all([page.waitForEvent('download'),page.evaluate(action=>{
        if(action==='json')J.saveJSON();else J.saveHTML(action==='group');
      },method)]);
      assert.equal(await d.failure(),null);
      assert.match(d.suggestedFilename(),/^JournAI-[a-f0-9]{8}-v\d+-(organizator|grupa)\.(html|json)$/);
      return d;
    }
    async function openDownloaded(d){
      const path=join(dirname(await d.path()),d.suggestedFilename());
      await d.saveAs(path);
      await open(path);
      return readFileSync(path,'utf8');
    }
    async function reject(doc){
      const before=await state(),n=prompts.length;
      await load(doc);
      assert.equal(prompts.length,n,'invalid export prompted for import');
      assert.deepEqual(await state(),before,'invalid export replaced local data');
    }
    await open(file);
    const current=await page.evaluate(()=>({...J.data,state:J.s}));
    assert(current.demo && !current.public && current.version>1 && current.lodgings.length>=2 && current.terms.length>=2);
    const old=structuredClone(current);
    const task=Object.values(current.checklists).flat()[0];
    old.version--;
    old.terms.reverse();
    old.lodgings.reverse().forEach(x=>x.prices.reverse());
    const hotel=old.lodgings.length-2,term=old.terms.length-2;
    const booking={status:'quoted',price:901.55,terms:'PRIVATE-QUOTE-783'};
    old.days[0].items.reverse();
    Object.assign(old.state,{hotel,focus:hotel,term,compare:[hotel,hotel+1],
      offers:{[hotel+':'+term]:booking,[(hotel+1)+':'+(term+1)]:{status:'unavailable'}},
      dayOrder:old.days.map(x=>x.id).reverse(),activityOrder:{old:['obsolete']},staySearch:'PRIVATE-KEYWORD',
      budget:{food:333,split:'car'},checked:{[task]:true,'PRIVATE-TASK':true}});
    Object.assign(old.state.members[0],{name:'PRIVATE-NAME',paid:6573,driver:true,car:1,room:'PRIVATE-ROOM'});
    old.state.passes[0]=1;
    const invalid=[
      doc=>{doc.id+='x'},doc=>{doc.version--},doc=>{doc.public=true},doc=>{delete doc.state},
      doc=>{doc.people--},doc=>{doc.state.members.pop()},doc=>{doc.calculator.passive++},
      doc=>{doc.profile='other'},doc=>{doc.passLabel='other'},
      doc=>{doc.terms[0].start='2000-02-02'},doc=>{doc.terms[0]=doc.terms[1]},
      doc=>{doc.lodgings[1].id='changed'},doc=>{delete doc.lodgings[0].id},
      doc=>{doc.lodgings[1].id=doc.lodgings[0].id},doc=>{doc.lodgings[0].units=97},
      doc=>{doc.state.offers['90:4']={price:100}},doc=>{doc.state.offers['0:0']={price:-2}},
      doc=>{doc.state.offers['0:0']={expires:'2025-02-29'}},doc=>{doc.state.members[0].car=95},
      doc=>{doc.state.members[0].paid=-1},doc=>{doc.state.budget.vehicles='cars'},
      doc=>{doc.state.budget.constructor='not-a-budget'},doc=>{doc.version++}
    ];
    for(const fn of invalid){const bad=structuredClone(old);fn(bad);await reject(bad)}
    await load(old);
    assert.deepEqual(await state(),current.state,'cancelled import changed the plan');
    assert(prompts.at(-1).includes('v'+old.version+' do v'+current.version));
    assert(prompts.at(-1).includes('Pominięte odhaczone zadania: 1'));
    accept=true;
    await load(old);
    const migrated=await state();
    assert.deepEqual([migrated.hotel,migrated.focus,migrated.term,migrated.compare],[1,1,1,[1,0]]);
    assert.deepEqual(migrated.offers,{'1:1':booking,'0:0':{status:'unavailable'}});
    assert.deepEqual(migrated.checked,{[task]:true});
    assert.equal(migrated.dayOrder,null);assert.equal(migrated.activityOrder,null);
    assert.equal(migrated.members[0].paid,6573);
    assert.equal(await page.evaluate(()=>J.stayEUR()),booking.price);
    await page.evaluate(()=>J.undo());assert.deepEqual(await state(),current.state);
    await page.evaluate(()=>J.redo());assert.deepEqual(await state(),migrated);
    await page.reload();assert.deepEqual(await state(),migrated);
    const owner=JSON.parse(readFileSync(await (await download('json')).path(),'utf8'));
    assert.deepEqual(owner.state,migrated);
    await page.evaluate(()=>J.reset());await load(owner);assert.deepEqual(await state(),migrated);
    await openDownloaded(await download('owner'));
    assert.deepEqual(await state(),migrated);
    // Plant canaries only in the demo tab, never in the source files.
    await page.evaluate(()=>{
      J.data.budgetTarget={min:100,max:9000,currency:'PLN',details:'PRIVATE-EXTRA'};
      J.data.lodgings[1].includesTax=false;
      J.data.lodgings[0].private=true;
      J.data.lodgings[0].address='PRIVATE-ADDRESS';
      J.data.days[1].private=true;J.data.days[1].title='PRIVATE-DAY';
      J.data.sources.push({id:'s',title:'Public',url:'https://demo.invalid/trip?token=PRIVATE-VALUE&page=12#PRIVATE-PIN'});
      J.data.sources.push({id:'x',title:'PRIVATE-SOURCE',private:true,url:'https://demo.invalid/trip'});
      J.data.sections.push({id:'quote',title:'PRIVATE-DRAFT',group:'W drodze',items:['PRIVATE-QUOTE']});
    });
    const html=await openDownloaded(await download('group'));
    assert.doesNotMatch(html,/PRIVATE-/);
    const shared=await page.evaluate(()=>J.data);
    assert(shared.public && shared.id!==owner.id);
    assert.deepEqual(shared.budgetTarget,{min:100,max:9000,currency:'PLN'});
    assert.equal(shared.lodgings[1].includesTax,false);
    assert.equal(shared.sources.find(x=>x.id==='s').url,'https://demo.invalid/trip?page=12');
    assert.equal(shared.days.length,current.days.length);
    assert.equal(shared.days[2].id,current.days[2].id);
    assert.equal((await state()).members[0].name,'Osoba 1');
    assert.deepEqual((await state()).offers,{});
    assert.deepEqual((await state()).checked,{});
    assert.equal(await page.evaluate(()=>J.stayEUR()),current.lodgings[1].prices[1]);
    await reject(owner);
    await page.evaluate(k=>J.update({checked:{[k]:true}}),task);
    const groupJSON=JSON.parse(readFileSync(await (await download('json')).path(),'utf8'));
    await reject({...groupJSON,version:groupJSON.version-1});
    await reject({...groupJSON,state:{...groupJSON.state,offers:{'0:0':booking}}});
    await page.evaluate(()=>J.reset());
    await load(groupJSON);
    assert.deepEqual((await state()).checked,{[task]:true});
    await openDownloaded(await download('owner'));
    assert.deepEqual((await state()).checked,{[task]:true});
    assert.deepEqual(errors,[]);
    console.log('PASS portability: '+invalid.length+' invalid exports, migration, undo, reload, group privacy and local progress');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack?.slice(0,1000));process.exitCode=1});

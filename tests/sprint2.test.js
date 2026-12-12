'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const plain=x=>JSON.parse(JSON.stringify(x));
function load(store=new Map()){
 const raw={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const ls=new Proxy(raw,{ownKeys:()=>[...store.keys()],getOwnPropertyDescriptor:(_,k)=>store.has(k)?{enumerable:true,configurable:true,value:store.get(k)}:undefined});
 let now=Date.parse('2026-12-07T10:00:00');
 class Clock extends Date {constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 let tick;
 const ctx={console,localStorage:ls,Date:Clock,Math,JSON,TextEncoder,
   addEventListener(){},setInterval(fn){tick=fn;return 1;},clearInterval(){tick=null;},
   UT:{UI:{$:sel=>sel==='.topbar-title'?{insertAdjacentHTML(){}}:null,toast(){}},Notify:{showSystem(){}},I18n:{t:x=>x}}};ctx.globalThis=ctx;vm.createContext(ctx);
 for(const name of ['utils','schema','db','seed','ics','study','focus'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js',name+'.js'),'utf8'),ctx);
 ctx.UT.DB.init({seed:false});ctx.UT.Focus.init();return {UT:ctx.UT,store,advance:n=>{now+=n;tick?.();}};
}
function course(DB){return DB.insert('courses',{name:'Math',color:'#2a78d6'});}
function block(){return {title:'Revision',date:'2026-12-07',startTime:'12:00',endTime:'13:00'};}
test('v1 migration preserves IDs, relationships, settings and adds empty planner tables',()=>{
 const a=load();const c=course(a.UT.DB);a.UT.DB.insert('tasks',{title:'Essay',courseId:c.id});a.UT.DB.saveSettings({userName:'Arsen',theme:'dark'});
 const meta=JSON.parse(a.store.get('unitask.v1.meta'));meta.schemaVersion=1;a.store.set('unitask.v1.meta',JSON.stringify(meta));a.store.delete('unitask.v1.studyBlocks');a.store.delete('unitask.v1.focusSessions');
 const b=load(a.store);assert.equal(b.UT.DB.settings().userName,'Arsen');assert.equal(b.UT.DB.settings().theme,'dark');assert.equal(b.UT.DB.all('tasks')[0].courseId,c.id);assert.equal(b.UT.DB.count('studyBlocks'),0);assert.equal(b.UT.DB.storageInfo().meta.schemaVersion,3);
});
test('study planner rejects overlapping classes but allows touching boundaries',()=>{
 const {UT}=load();const c=course(UT.DB);UT.DB.insert('classes',{courseId:c.id,day:1,startTime:'12:30',endTime:'14:00'});
 assert.throws(()=>UT.Study.saveBlock(block()),/Overlaps with Math/);
 assert.ok(UT.Study.saveBlock({...block(),startTime:'11:30',endTime:'12:30'}));
});
test('study planner rejects overlaps and excludes the edited block itself',()=>{
 const {UT}=load();const b=UT.Study.saveBlock(block());assert.throws(()=>UT.Study.saveBlock({...block(),title:'Other'}),/Overlaps/);
 assert.equal(UT.Study.saveBlock({...block(),title:'Updated'},b.id).id,b.id);
});
test('invalid dates and reverse time are rejected',()=>{
 const {UT}=load();assert.throws(()=>UT.Study.saveBlock({...block(),date:'2026-02-30'}),/valid date/);
 assert.throws(()=>UT.Study.saveBlock({...block(),endTime:'11:00'}),/after/);
 assert.throws(()=>UT.DB.insert('tasks',{title:'x',dueDate:'2026-02-30'}),/invalid date/);
});
test('free slot search skips classes and existing study blocks',()=>{
 const {UT}=load();const c=course(UT.DB);UT.DB.insert('classes',{courseId:c.id,day:1,startTime:'10:00',endTime:'12:00'});UT.Study.saveBlock(block());
 assert.equal(UT.Study.suggestSlot('2026-12-07').startTime,'13:00');assert.equal(UT.Study.suggestSlot('2026-12-06'),null);
});
test('week summary counts class minutes, study minutes and open deadlines',()=>{
 const {UT}=load();const c=course(UT.DB);UT.DB.insert('classes',{courseId:c.id,day:1,startTime:'09:00',endTime:'10:30'});UT.Study.saveBlock(block());UT.DB.insert('tasks',{title:'Due',dueDate:'2026-12-07'});UT.DB.insert('tasks',{title:'Done',dueDate:'2026-12-07',status:'done'});
 const day=UT.Study.weekSummary('2026-12-07')[0];assert.equal(day.classMinutes,90);assert.equal(day.studyMinutes,60);assert.equal(day.tasks.length,1);
});
test('deleting a task preserves study plans and focus history with null links',()=>{
 const {UT}=load();const t=UT.DB.insert('tasks',{title:'Essay'});const b=UT.Study.saveBlock({...block(),taskId:t.id});UT.DB.insert('focusSessions',{title:'Essay',taskId:t.id,minutes:25,endedAt:new Date().toISOString()});UT.DB.remove('tasks',t.id);
 assert.equal(UT.DB.get('studyBlocks',b.id).taskId,null);assert.equal(UT.DB.all('focusSessions')[0].taskId,null);assert.deepEqual(plain(UT.DB.integrityCheck()),[]);
});
test('focus pause/resume preserves remaining time and reset does not record a session',()=>{
 const a=load();a.UT.Focus.start();a.advance(60000);a.UT.Focus.pause();assert.equal(a.UT.Focus.remaining(),24*60000);a.advance(300000);assert.equal(a.UT.Focus.remaining(),24*60000);a.UT.Focus.resume();a.advance(60000);assert.equal(a.UT.Focus.remaining(),23*60000);a.UT.Focus.reset();assert.equal(a.UT.DB.count('focusSessions'),0);
});
test('expired timer saves exactly one session, including after reload',()=>{
 const a=load();a.UT.Focus.setMinutes(1);a.UT.Focus.start();const b=load(a.store);b.advance(60001);assert.equal(b.UT.Focus.state.phase,'break');assert.equal(load(b.store).UT.DB.count('focusSessions'),1);assert.equal(b.UT.DB.count('focusSessions'),1);assert.equal(b.UT.DB.all('focusSessions')[0].minutes,1);
});
test('break timers do not increase focused minutes; active timer cannot be replaced',()=>{
 const a=load();a.UT.Focus.startBreak();assert.throws(()=>a.UT.Focus.start(),/current timer/);a.advance(300001);assert.equal(a.UT.Focus.state.phase,'idle');assert.equal(a.UT.DB.count('focusSessions'),0);
});
test('focus rejects invalid durations and missing tasks',()=>{
 const {UT}=load();assert.throws(()=>UT.Focus.setMinutes(0),/1 to 120/);assert.throws(()=>UT.Focus.setMinutes(1.5),/1 to 120/);assert.throws(()=>UT.Focus.setTask('missing'),/no longer/);
});
test('import validation failure leaves persisted bytes unchanged',()=>{
 const {UT,store}=load();const c=course(UT.DB);UT.DB.insert('tasks',{title:'Original',courseId:c.id});const backup=UT.DB.exportData();backup.tables.courses[0].name='Changed';backup.tables.tasks.push({title:'Broken',courseId:'missing'});
 const before=plain([...store]);assert.throws(()=>UT.DB.importData(backup),/foreign key/);assert.deepEqual(plain([...store]),before);assert.equal(UT.DB.all('courses')[0].name,'Math');
});
test('Merged backup round-trip preserves study history and clears active timer',()=>{
 const {UT}=load();UT.Study.saveBlock(block());UT.Focus.start();const b=load();b.UT.Focus.start();b.UT.DB.importData(plain(UT.DB.exportData()));assert.equal(b.UT.DB.count('studyBlocks'),1);assert.equal(b.UT.Focus.state.phase,'idle');
});
test('calendar includes recurring classes, dated blocks and only open deadlines',()=>{
 const {UT}=load();const c=course(UT.DB);UT.DB.insert('classes',{courseId:c.id,day:1,startTime:'09:00',endTime:'10:00',location:'Room, 1; North'});UT.Study.saveBlock(block());UT.DB.insert('tasks',{title:'Essay',dueDate:'2026-12-08'});UT.DB.insert('tasks',{title:'Hidden completed',status:'done',dueDate:'2026-12-08'});
 const text=UT.Study.calendarText();assert.ok(text.includes('RRULE:FREQ=WEEKLY;BYDAY=MO'));assert.ok(text.includes('LOCATION:Room\\, 1\\; North'));assert.ok(text.includes('DTSTART;VALUE=DATE:20261208'));assert.ok(text.includes('DTSTART:20261207T120000'));assert.equal((text.match(/BEGIN:VEVENT/g)||[]).length,3);
});
test('calendar escapes newlines and folds long UTF-8 lines',()=>{
 const {UT}=load();UT.DB.insert('tasks',{title:'Ә'.repeat(80)+'\nEND:VEVENT',dueDate:'2026-12-08'});const text=UT.Study.calendarText();assert.ok(text.includes('\\nEND:VEVENT'));assert.equal((text.match(/\r\nEND:VEVENT\r\n/g)||[]).length,1);for(const line of text.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
});

test('sprint backup and local upgrade recover start times, task links and paused timer', () => {
  const a = load();
  const c = course(a.UT.DB);
  const task = a.UT.DB.insert('tasks', {title:'Essay', courseId:c.id});
  const data = a.UT.DB.exportData();
  data.schemaVersion = 2;
  data.tables.focusSessions = [{id:'foc_old',title:'Essay',taskId:task.id,minutes:25,endedAt:'2026-12-07T10:25:00Z'}];
  delete data.tables.grades;
  data.settings.focusTimer = {mode:'focus', minutes:25, running:false, remainingMs:30000, endsAt:Date.now(), taskId:task.id};
  a.store.set('unitask.v1.meta', JSON.stringify({schemaVersion:2}));
  a.store.set('unitask.v1.settings', JSON.stringify(data.settings));
  a.store.set('unitask.v1.focusSessions', JSON.stringify(data.tables.focusSessions));
  const b = load(a.store);
  assert.equal(b.UT.Focus.remaining(),30000);
  assert.equal(b.UT.DB.all('focusSessions')[0].startedAt,'2026-12-07T10:00:00.000Z');
  b.UT.DB.importData(data);
  assert.equal(b.UT.DB.all('focusSessions')[0].courseId,c.id);
  assert.equal(b.UT.Focus.state.phase,'idle');
});

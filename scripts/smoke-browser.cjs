/* Optional end-to-end checks. Start the app on port 8088 first.
 * Requires Playwright and a Chromium installation (not runtime dependencies).
 * BROWSER_PATH can point to an existing Chrome/Chromium binary.
 */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{}),args:['--no-sandbox']});
 try {
 const p=await browser.newPage({viewport:{width:1440,height:1000}});let errors=[],checks=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error' && !m.text().includes('Failed to load resource'))errors.push(m.text());});
 const ok=x=>{checks.push(x);console.log('PASS '+x)};
 p.setDefaultTimeout(6500);
 await p.addInitScript(()=>{sessionStorage.setItem('unitask.guest','1');localStorage.setItem('unitask.lang','en');});
 const route=async r=>{await p.goto((process.env.BASE_URL||'http://127.0.0.1:8088')+'/#/'+r);await p.waitForFunction(r=>location.hash==='#/'+r&&document.querySelector('.view-'+r)?.textContent.trim().length>0,r);};
 await route('planner');
 await p.locator('#new-block').click();
 await p.locator('[name=title]').fill('Physics exam revision');
 const tomorrow=await p.evaluate(()=>UT.U.isoPlusDays(1));
 await p.locator('[name=date]').fill(tomorrow);await p.locator('#suggest-slot').click();
 assert.match(await p.locator('#slot-hint').textContent(),/Free slot/);
 await p.getByRole('button',{name:'Save study block',exact:true}).click();
 await p.waitForFunction(()=>document.getElementById('modal-root').hidden);
 assert.equal(await p.evaluate(()=>UT.DB.all('studyBlocks').length),1);
 await p.reload();await p.locator('.view-planner').waitFor();assert.equal(await p.evaluate(()=>UT.DB.all('studyBlocks').length),1);ok('Study block creation, free-hour suggestion and reload persistence');
 await p.locator('#new-block').click();await p.locator('[name=title]').fill('Duplicate slot');
 const block=await p.evaluate(()=>UT.DB.all('studyBlocks')[0]);
 for(const k of ['date','startTime','endTime'])await p.locator(`[name=${k}]`).fill(block[k]);
 await p.getByRole('button',{name:'Save study block',exact:true}).click();
 await p.locator('.field-error').waitFor();assert.match(await p.locator('.field-error').first().textContent(),/Overlaps/);assert.equal(await p.evaluate(()=>UT.DB.all('studyBlocks').length),1);ok('Visible overlap error prevents saving');
 const submit=p.locator('.modal-foot button[type=submit]');await submit.focus();await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Close');await p.keyboard.press('Shift+Tab');assert.equal(await p.evaluate(()=>document.activeElement.type),'submit');await p.keyboard.press('Escape');assert.equal(await p.locator('#modal-root').isVisible(),false);ok('Modal Tab wrap, reverse Tab and Escape');
 const downloadPromise=p.waitForEvent('download');await p.locator('#export-calendar').click();const download=await downloadPromise;assert.match(download.suggestedFilename(),/\.ics$/);const content=fs.readFileSync(await download.path(),'utf8');assert.match(content,/RRULE:FREQ=WEEKLY/);assert.match(content,/Physics exam revision/);ok('ICS download contains classes and saved study block');
 await route('calendar');
 await p.evaluate(date=>{const d=UT.U.parseDate(date);if(d.getMonth()!==new Date().getMonth())document.querySelector('[data-nav="1"]').click()},tomorrow);
 await p.locator('[data-day="'+tomorrow+'"]').click();
 assert.equal(await p.locator('[data-study-id]').textContent(),'Physics exam revision');
 await p.locator('[data-study-id]').click();
 assert.equal(await p.locator('[name=title]').inputValue(),'Physics exam revision');
 await p.keyboard.press('Escape');ok('Month view shows planner blocks and opens their editor');
 await route('tasks');await p.locator('[data-layout=board]').click();assert.equal(await p.locator('.kcol').count(),3);
 const first=p.locator('[data-status-task]').first();const id=await first.getAttribute('data-status-task');await first.selectOption('done');assert.equal(await p.evaluate(id=>UT.DB.get('tasks',id).status,id),'done');assert.ok(await p.evaluate(id=>UT.DB.get('tasks',id).completedAt,id));ok('Board status change updates saved task and completion timestamp');
 const keyCard=p.locator('.kcol-done .kcard').first(); const keyId=await keyCard.getAttribute('data-id');
 await keyCard.press('Shift+ArrowLeft');assert.equal(await p.evaluate(id=>UT.DB.get('tasks',id).status,keyId),'in_progress');ok('Keyboard board moves still work alongside the status menu');
 await p.locator('[data-layout=list]').click();await p.locator('[data-view=today]').click();assert.equal(await p.evaluate(()=>document.querySelectorAll('#task-results .task').length===UT.DB.count('tasks',t=>t.status!=='done'&&t.dueDate===UT.U.todayISO())),true);ok('Due-today filter excludes other dates');
 await route('notes');await p.locator('#add-note').click();await p.locator('[name=template]').selectOption('exam');const text=await p.locator('[name=content]').inputValue();assert.match(text,/Practice questions/);await p.locator('[name=template]').selectOption('lecture');assert.equal(await p.locator('[name=content]').inputValue(),text);await p.locator('[name=title]').fill('Revision checklist');await p.getByRole('button',{name:'Create note',exact:true}).click();await p.waitForFunction(()=>document.getElementById('modal-root').hidden);ok('Note template saves and protects existing text');
 await route('focus');await p.locator('[data-act=start]').click();await p.locator('[data-act=pause]').click();const remain=await p.evaluate(()=>UT.Focus.remaining());await p.reload();await p.locator('[data-act=resume]').waitFor();assert.equal(await p.evaluate(()=>UT.Focus.remaining()),remain);await p.locator('[data-act=resume]').click();await route('dashboard');await p.locator('#focus-pill').waitFor();ok('Focus pause/reload/resume and sidebar indicator');
 // Simulated elapsed time solely for automated verification; never seed demo history.
 const n=await p.evaluate(()=>{const t=UT.Focus.state;localStorage.setItem(UT.DB.key('focus'),JSON.stringify({...t,endsAt:Date.now()-1}));return UT.DB.count('focusSessions');});
 for(let i=0;i<2;i++){await p.reload();await p.locator('.view-dashboard').waitFor();assert.equal(await p.evaluate(()=>UT.DB.count('focusSessions')),n+1);}ok('Expired focus timer records exactly once across reload');
 await route('focus');await p.locator('[data-act=break]').click();await p.locator('[data-act=reset]').click();await p.getByRole('button',{name:'Discard',exact:true}).click();assert.equal(await p.evaluate(()=>UT.Focus.state.phase),'idle');ok('Reset confirmation discards active break');
 for(const width of [1440,390]){
  await p.setViewportSize({width,height:950});
  for(const name of ['dashboard','tasks','schedule','planner','focus','notes','courses','progress','calendar','grades','settings']){
   await route(name);await p.waitForTimeout(80);
   const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
   assert.equal(overflow,false,`${name} overflow at ${width}`);
  }ok(`All eleven routes render without horizontal page overflow at ${width}px`);
 }
 await p.evaluate(()=>{UT.DB.saveSettings({theme:'dark'});UT.applyTheme()});await route('planner');assert.equal(await p.locator('.planner-day').count(),7);assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');ok('Dark theme planner renders');
 for(const [lang,label] of [['ru','План учёбы'],['kk','Оқу жоспары']]){
   const translated=await browser.newPage();
   await translated.addInitScript(lang=>{sessionStorage.setItem('unitask.guest','1');localStorage.setItem('unitask.lang',lang)},lang);
   await translated.goto((process.env.BASE_URL||'http://127.0.0.1:8088')+'/#/planner');
   await translated.locator('.planner-day').first().waitFor();
   assert.equal(await translated.locator('#page-title').textContent(),label);
   await translated.close();
 }
 ok('Planner loads in Russian and Kazakh');
 assert.deepEqual(errors,[]);ok('No browser runtime errors');
 console.log(JSON.stringify({passed:checks.length,checks},null,2));
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});

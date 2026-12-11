(function(UT){
  'use strict';
  const {DB,U,UI,Focus}=UT;const esc=U.esc;let root;
  const page={
    title:'Focus timer',subtitle:()=> 'One task. One focused session.',actions:()=>'',
    mount(view){
      root=view;
      root.addEventListener('click',async e=>{
        const b=e.target.closest('[data-focus]');if(!b)return;
        try{
          const act=b.dataset.focus;
          if(act==='start')Focus.start({minutes:root.querySelector('#focus-duration').value,taskId:root.querySelector('#focus-task').value||null});
          if(act==='break')Focus.start({minutes:5,mode:'break'});
          if(act==='pause')Focus.pause();
          if(act==='resume')Focus.resume();
          if(act==='reset' && await UI.confirm({title:'Discard this timer?',message:'This unfinished session will not be added to your history.',confirmLabel:'Discard'}))Focus.reset();
        }catch(ex){UI.toast(ex.message,'error');}
      });page.update();
    },
    update(){
      const t=Focus.get();
      const all=DB.all('focusSessions',{sort:(a,b)=>b.endedAt.localeCompare(a.endedAt)});
      const today=all.filter(x=>U.toISODate(new Date(x.endedAt))===U.todayISO());
      const last7=all.filter(x=>U.toISODate(new Date(x.endedAt))>=U.isoPlusDays(-6)&&U.toISODate(new Date(x.endedAt))<=U.todayISO());
      const minutes=list=>list.reduce((s,x)=>s+x.minutes,0);
      const selected=root.querySelector('#focus-task')?.value||'';
      const duration=root.querySelector('#focus-duration')?.value||'25';
      root.innerHTML=`<div class="focus-layout"><section class="card focus-card">
        <span class="eyebrow">${t?(t.mode==='focus'?'FOCUS SESSION':'SHORT BREAK'):'MAKE A LITTLE PROGRESS'}</span>
        <h2>${t?esc(t.mode==='break'?'Take a breath':t.title):'What will you work on?'}</h2>
        <p class="focus-clock" id="focus-countdown" aria-label="Time remaining">${t?'…':'25:00'}</p>
        ${!t?`<div class="focus-fields"><label class="field"><span>Task</span><select id="focus-task"><option value="">Independent study</option>${DB.all('tasks',{where:x=>x.status!=='done',sort:(a,b)=>(a.dueDate||'9').localeCompare(b.dueDate||'9')}).map(x=>`<option value="${x.id}" ${selected===x.id?'selected':''}>${esc(x.title)}</option>`).join('')}</select></label>
        <label class="field"><span>Session length</span><select id="focus-duration">${[15,25,45,60].map(m=>`<option value="${m}" ${duration===String(m)?'selected':''}>${m} minutes</option>`).join('')}</select></label></div>
        <div class="focus-actions"><button class="btn btn-primary" data-focus="start">${UI.icon('clock')}Start focus</button><button class="btn btn-ghost" data-focus="break">5-minute break</button></div>`:
        `<p class="muted small">${t.running?'Timer running':'Paused'} · ${t.minutes} minutes${t.mode==='focus'?' · Recorded when the timer ends':''}</p><div class="focus-actions"><button class="btn btn-primary" data-focus="${t.running?'pause':'resume'}">${t.running?'Pause':'Resume'}</button><button class="btn btn-ghost" data-focus="reset">Reset</button></div>`}
        <p id="focus-error" class="text-critical small" role="alert"></p>
        <p class="muted small focus-disclaimer">The timer uses elapsed clock time and survives reloads. When this app is closed, completion is recorded on your next visit. It does not measure attention or send background alerts.</p>
      </section><div class="stack"><section class="card"><h2 class="card-title">Your focus this week</h2><div class="focus-totals"><div><b>${minutes(today)}</b><span>minutes today</span></div><div><b>${minutes(last7)}</b><span>minutes in 7 days</span></div><div><b>${today.length}</b><span>sessions today</span></div></div></section>
      <section class="card"><h2 class="card-title">Recent sessions</h2>${all.length?`<ul class="focus-history">${all.slice(0,8).map(x=>`<li><div><b>${esc(x.title)}</b><small class="muted">${esc(U.formatDateTime(x.endedAt))}${x.taskId?'':' · Independent / unlinked'}</small></div><span class="pill">${x.minutes} min</span></li>`).join('')}</ul>`:'<p class="muted">No sessions yet. Complete a timer to start your history.</p>'}</section></div></div>`;
      if(t) { const seconds=Math.ceil(Focus.remaining(t)/1000);root.querySelector('#focus-countdown').textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`; }
      else { const select=root.querySelector('#focus-duration');const update=()=>root.querySelector('#focus-countdown').textContent=select.value+':00';select.onchange=update;update(); }
    }
  };UT.pages=UT.pages||{};UT.pages.focus=page;
})(globalThis.UT=globalThis.UT||{});

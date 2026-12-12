(function (UT) {
  'use strict';
  const { DB, U, UI, Study } = UT;
  const esc = U.esc;
  let root, week = U.toISODate(U.startOfWeek(new Date()));
  const hours = mins => (mins / 60).toFixed(1).replace('.0', '');
  function editor(block, defaults = {}) {
    const b = block || { date: U.todayISO(), startTime: '16:00', endTime: '17:00', ...defaults };
    UI.openModal({ title: block ? 'Edit study block' : 'Plan a study block', submitLabel: 'Save study block',
      body: `${UI.F.text('title', 'What will you study?', b.title, 'maxlength="120" placeholder="e.g. Revise calculus"')}
      ${UI.F.select('taskId', 'Linked task (optional)', [['','Independent study'], ...DB.all('tasks',{where:t=>t.status!=='done'||t.id===b.taskId}).map(t=>[t.id,t.title])], b.taskId)}
      ${UI.F.input('date','date','Date',b.date)}
      <div class="grid-2">${UI.F.input('time','startTime','Starts',b.startTime)}${UI.F.input('time','endTime','Ends',b.endTime)}</div>
      <button type="button" class="btn btn-ghost btn-sm" id="suggest-slot">${UI.icon('clock')}Find a free hour</button>
      <p class="small muted" id="slot-hint" role="status">Checks your classes and study blocks within your study day.</p>`,
      onOpen(dialog) {
        dialog.querySelector('[name=taskId]').addEventListener('change',e=> { const t=DB.get('tasks',e.target.value); const title=dialog.querySelector('[name=title]'); if(t&&!title.value.trim()) title.value=t.title; });
        dialog.querySelector('#suggest-slot').addEventListener('click',()=>{
          const date=dialog.querySelector('[name=date]').value;
          const hint=dialog.querySelector('#slot-hint');
          if(!date) { hint.textContent='Choose a date first.'; return; }
          const slot=Study.suggestSlot(date,60,b.id);
          if(!slot) { hint.textContent='No free hour found in your study day. Choose another date or shorter times.';return; }
          dialog.querySelector('[name=startTime]').value=slot.startTime;
          dialog.querySelector('[name=endTime]').value=slot.endTime;
          hint.textContent=`Free slot: ${slot.startTime}–${slot.endTime}. Review and save to reserve it.`;
        });
      },
      onSubmit(values) { Study.saveBlock(values,b.id); UI.toast('Study block saved','success'); }
    });
  }
  const page = {
    title:'Study planner', subtitle:()=> 'Your classes, study time and deadlines in one week',
    actions:()=> `<button class="btn btn-ghost" id="export-calendar">${UI.icon('download')}<span>Export calendar</span></button><button class="btn btn-primary" id="new-block">${UI.icon('plus')}<span>Study block</span></button>`,
    mount(view) {
      root=view;
      document.getElementById('new-block').onclick=()=>editor(null);
      document.getElementById('export-calendar').onclick=Study.downloadCalendar;
      root.addEventListener('click',e=>{
        const b=e.target.closest('[data-action]');if(!b)return;
        const act=b.dataset.action;
        if(act==='prev'||act==='next'){week=U.toISODate(U.addDays(U.parseDate(week),act==='prev'?-7:7));page.update();}
        if(act==='today'){week=U.toISODate(U.startOfWeek(new Date()));page.update();}
        if(act==='add')editor(null,{date:b.dataset.date});
        if(act==='edit')editor(DB.get('studyBlocks',b.dataset.id));
        if(act==='delete'){const row=DB.get('studyBlocks',b.dataset.id);if(row)UT.actions.remove('studyBlocks',row.id,row.title);}
        if(act==='task')UT.openTaskEditor(DB.get('tasks',b.dataset.id));
      });page.update();
    },
    update() {
      const days=Study.weekSummary(week), courses=DB.index('courses');
      const classMins=days.reduce((n,d)=>n+d.classMinutes,0), studyMins=days.reduce((n,d)=>n+d.studyMinutes,0);
      const due=days.reduce((n,d)=>n+d.tasks.length,0);
      const capacity=days.filter(d=>d.classMinutes+d.studyMinutes>480).length;
      root.innerHTML=`<section class="stats">
        <div class="stat"><span class="stat-label">Classes this week</span><b class="stat-value">${hours(classMins)} h</b><span class="muted small">Your weekly timetable</span></div>
        <div class="stat"><span class="stat-label">Planned study</span><b class="stat-value">${hours(studyMins)} h</b><span class="muted small">Time you have reserved</span></div>
        <div class="stat"><span class="stat-label">Open deadlines</span><b class="stat-value">${due}</b><span class="muted small">Due in this calendar week</span></div>
        <div class="stat ${capacity?'stat-critical':''}"><span class="stat-label">Busy days</span><b class="stat-value">${capacity}</b><span class="muted small">More than 8 h of planned activity</span></div>
      </section>
      <div class="week-controls"><div class="btn-row"><button class="btn btn-ghost" data-action="prev" aria-label="Previous week">←</button><button class="btn btn-ghost" data-action="today">This week</button><button class="btn btn-ghost" data-action="next" aria-label="Next week">→</button></div><b>${esc(U.formatDate(week))} – ${esc(U.formatDate(days[6].date,{year:true}))}</b></div>
      <p class="muted small planner-help">Classes repeat weekly. Study blocks are dated. Calendar export is a file snapshot using local times, not Google sync.</p>
      <div class="planner-grid">${days.map(d=>{
        const items=d.classes.map(c=>({...c,title:(courses.get(c.courseId)||{}).name||'Class',kind:'class'})).concat(d.blocks.map(b=>({...b,kind:'study'}))).sort((a,b)=>a.startTime.localeCompare(b.startTime));
        return `<section class="card planner-day ${d.date===U.todayISO()?'planner-today':''}"><header><div><span class="eyebrow">${U.DAY_NAMES[U.isoWeekday(U.parseDate(d.date))-1]}</span><h3>${esc(U.formatDate(d.date))}</h3></div><button class="icon-btn" data-action="add" data-date="${d.date}" aria-label="Add study block on ${d.date}">${UI.icon('plus')}</button></header>
        <p class="muted tiny">${hours(d.classMinutes+d.studyMinutes)} h planned${d.classMinutes+d.studyMinutes>480?' · Heavy day':''}</p>
        <div class="planner-events">${items.length?items.map(x=>`<div class="planner-event ${x.kind==='study'?'study-event':''}"><span class="tiny">${x.startTime}–${x.endTime} · ${x.kind==='study'?'Study':'Class'}</span>
        ${x.kind==='study'?`<button class="text-button" translate="no" data-action="edit" data-id="${esc(x.id)}">${esc(x.title)}</button><button class="icon-btn icon-btn-sm" data-action="delete" data-id="${esc(x.id)}" aria-label="Delete study block ${esc(x.title)}">${UI.icon('trash')}</button>`:`<b translate="no">${esc(x.title)}</b><small translate="no" class="muted">${esc(x.location||'')}</small>`}</div>`).join(''):'<p class="muted small">No planned activities.</p>'}</div>
        ${d.tasks.length?`<div class="planner-deadlines"><span class="eyebrow">DEADLINES</span>${d.tasks.map(t=>`<button class="text-button" translate="no" data-action="task" data-id="${esc(t.id)}">${UI.icon('flag')}${esc(t.title)}</button>`).join('')}</div>`:''}</section>`;
      }).join('')}</div>`;
    }
  };
  UT.pages=UT.pages||{};UT.pages.planner=page;UT.openStudyEditor=editor;
})(globalThis.UT=globalThis.UT||{});

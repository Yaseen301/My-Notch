const prayerNames=['Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha']
const extras=[[2],[2],[4,2],[],[2],[2]]
const checks=()=>state.checks[day()]||[]
function prayers(offset=0){
  const coords=new adhan.Coordinates(state.lat,state.lon),params=adhan.CalculationMethod[state.method]()
  if(state.hanafi)params.madhab=adhan.Madhab.Hanafi
  const times=new adhan.PrayerTimes(coords,toDate(day(offset)),params)
  return prayerNames.map((n,i)=>({name:n,at:times[n.toLowerCase()],i})).filter(p=>Number.isFinite(+p.at))
}
let schedule,nextPrayer,prayerKey,reminderUntil=0
function updatePrayer(){
  if(prayerKey===day()&&nextPrayer&&nextPrayer.at>now())return
  if(prayerKey&&prayerKey!==day()){
    if(draftDate===prayerKey)draftDate=day()
    if(cursor===prayerKey)cursor=day()
    if(open&&page==='progress')render()
  }
  if(prayerKey===day()&&nextPrayer&&now()-nextPrayer.at<60000&&state.alert){
    reminderUntil=now()+45000
    call('alert','It’s time for '+nextPrayer.name)
  }
  prayerKey=day();schedule=prayers()
  nextPrayer=schedule.find(p=>p.at>now())||prayers(1)[0]
  if(open&&page==='home')render()
}
function prayerCard(){
  const done=checks(),count=done.reduce((n,k)=>n+(k.startsWith('r')?Number(k.at(-1)):0),0)
  const pct=d=>percent((state.checks[d]||[]).filter(k=>!k.startsWith('r')).length,7)
  return card(`<div class="row spread">${btn('go:settings','Prayer location and method','<b id="next" class="green"></b>')}
    <small>Rawatib ${count}/12</small>${['Quran','Morning dhikr'].map((l,i)=>btn('check:m'+i,l,icon(done.includes('m'+i)?'circle-check':'circle',10)+l,'chip '+(done.includes('m'+i)?'green':''))).join('')}</div>
    <div class="row grow" style="gap:10px"><div class="row grow">${schedule.map(({name,at,i})=>{
      const checked=done.includes('p'+i)
      return `<div class="prayer ${nextPrayer?.i===i?'next':''}">${btn('check:p'+i,name+' · '+at.toLocaleTimeString('en-US',{timeStyle:'short'}),icon(checked?'circle-check':i===1?'sunrise':'circle',14)+'<b>'+name+'</b><span>'+hm(at)+'</span>',checked?'green':'')}<div class="row center">${i===1?'':extras[i].map(n=>btn('check:r'+i+n,n+' voluntary units','+'+n,done.includes('r'+i+n)?'picked':'')).join('')}</div></div>`
    }).join('')||'<small>Check location settings</small>'}</div>${weekly(pct,'#a7ff27')}</div>`,'prayers')
}
actions.check=k=>{state.checks[day()]=checks().includes(k)?checks().filter(x=>x!==k):[...checks(),k];save();render()}
const sampleTasks=[
 ['Edit the video','Work','13:00','14:00',1,2],['Go to the gym','','14:00','14:30',0,0],['Read 10 pages','Study','14:30','15:00',0,0],['Buy a new charger','','','',0,1],['Reply to the client','Work','11:00','12:00',2,0],['Review notes','Study','','',2,0],['Plan the next shoot','Work','','',0,0,1],['Finish the assignment','Study','','',0,0,2]
]
if(!localStorage.getItem('notch')){
  state.tasks=sampleTasks.map(([title,project,start,end,status,flag,offset])=>({title,project,start,end,status,flag,date:day(offset),example:true}))
  state.events=[{name:'Project deadline',date:day(6),i:0,example:true},{name:'Umrah trip',date:day(23),i:1,example:true},{name:'Family gathering',date:day(38),i:2,example:true}]
  state.notes=['Ideas for the week\n• Film the before and after\n• Call the client\n• Buy a new charger']
  save()
}
let taskView=0,filter='',detail=-1,draftFlag=0,draftDate=day(),draftProject='',draftStart='',draftEnd='',draftTitle='',popup=''
const todayTasks=()=>state.tasks.filter(t=>t.date===day())
const completion=d=>{let a=state.tasks.filter(t=>t.date===d);return percent(a.filter(t=>t.status===2).length,a.length)}
const projects=()=>[...new Set(state.tasks.map(t=>t.project).filter(Boolean))]
const statusNames=['To do','In progress','Completed']
const field=(k,type,value,label,cls='')=>`<input class="${cls}" aria-label="${esc(label)}" data-field="${k}" type="${type}" value="${esc(value)}" placeholder="${esc(label)}" maxlength="240">`
function taskRow(t,mini=false){
  const i=state.tasks.indexOf(t),done=t.status===2
  return `<div class="task row ${['','doing','done'][t.status]}">
  ${ib('done:'+i,done?'Reopen task':'Complete task',['circle','circle-dashed','circle-check'][t.status],'status',12)}
  ${btn('task:'+i,t.title,esc(t.title),'cut grow left')}
  ${t.start?'<small>'+esc(t.start)+(t.end?'–'+esc(t.end):'')+'</small>':''}
  ${mini?'':(t.project?btn('project:'+projects().indexOf(t.project),t.project,esc(t.project),'project cut'):'')+ib('flag:'+i,'Change priority','flag',['faint','blue','pink'][t.flag],10)}
  ${ib('deleteTask:'+i,'Remove task','x','faint',10)}</div>`
}
function taskInput(mini=false){
  return `<div class="row">${field('new','text',draftTitle,mini?'Add a task and press Enter':'New task… use #project to group it','grow')}
  ${mini?'':btn('popup:date','Due date',icon('calendar-days',11)+(draftDate===day()?'Today':draftDate),'chip')}
  ${ib('popup:time','Set time','clock','soft',12)}
  ${mini?'':ib('flag:new','Set priority','flag','soft '+['muted','blue','pink'][draftFlag],11)+ib('popup:project','Project','hash','soft',11)}
  ${ib('addTask','Add task','plus','soft',11)}</div>${popup?`<div class="row">${popup==='time'?field('start','time',draftStart,'Start')+field('end','time',draftEnd,'End'):popup==='date'?field('date','date',draftDate,'Due date'):field('project','text',draftProject,'Project','grow')}${pill('popup:','Done')}</div>`:''}`
}
function homeTasks(){
  const items=todayTasks()
  return card(`<div class="row spread">${btn('go:tasks','Open tasks',tag('list-checks','Today’s tasks'))}<small>${items.filter(t=>t.status===2).length}/${items.length}</small></div><div class="row grow"> <div class="col grow">${taskInput(true)}<div class="scroll" style="height:66px">${items.map(t=>taskRow(t,true)).join('')||'<small>You’re all caught up.</small>'}</div></div>${weekly(completion,'#ff4084')}</div>`,'homeTasks')
}
function taskInfo(items){
  const t=state.tasks[detail]
  if(t)return `<div class="row spread">${tag('square-pen','Edit task')}${ib('task:-1','Close details','x')}</div>
  ${field('title','text',t.title,'Task name')}${field('projectEdit','text',t.project,'Project')}
  <div class="row">${field('due','date',t.date,'Due date','grow')}${ib('flag:'+detail,'Priority','flag',['muted','blue','pink'][t.flag])}</div>
  <div class="row">${field('from','time',t.start,'Start time','grow')}${field('to','time',t.end,'End time','grow')}</div>
  <div class="row">${statusNames.map((l,i)=>pill('status:'+i,l,i===t.status)).join('')}</div><textarea class="grow" id="taskNote" placeholder="Details" aria-label="Task details">${esc(t.note)}</textarea>${pill('task:-1','Done')}`
  return `<div class="row spread">${tag('chart-no-axes-column','At a glance')}${filter?pill('project:-1','Reset'):''}</div><div class="row spread">${weekly(completion,'#ff4084')}<div class="col">${['Overdue','In progress','Upcoming'].map((label,i)=>`<span class="row spread">${label}<b style="color:${colors[i+1]}">${state.tasks.filter(t=>i===0?t.date<day()&&t.status!==2:i===1?t.status===1:t.date>day()&&t.status!==2).length}</b></span>`).join('')}</div></div>
  <div class="col scroll grow">${projects().map((p,i)=>btn('project:'+i,p,'<span class="project">'+esc(p)+'</span>'+state.tasks.filter(t=>t.project===p&&t.status!==2).length+' left','spread chip')).join('')}</div>
  <small>Click a task to edit its details.</small>`
}
panels.tasks=()=>{
  const items=state.tasks.filter(t=>(taskView!==0||t.date===day())&&(!filter||filter===t.project))
  const groups=[1,0,2].map(i=>{
    const rows=items.filter(t=>t.status===i)
    return `<div class="group"><div class="row muted"><i style="color:${[ '#aaa',colors[0],colors[2] ][i]}" class="dot"></i>${statusNames[i]} · ${rows.length}</div>${rows.map(t=>taskRow(t)).join('')}</div>`
  }).join('')
  return card(taskInfo(items),'info')+card(`<div class="row">${tag('list-checks','Tasks')}<div class="seg">${['Today '+todayTasks().filter(t=>t.status!==2).length,'Upcoming '+state.tasks.filter(t=>t.date>day()&&t.status!==2).length,'Board'].map((v,i)=>pill('view:'+i,v,i===taskView)).join('')}</div>
    <select class="right" aria-label="Filter by project" id="projectFilter"><option value="">All projects</option>${projects().map(p=>`<option ${p===filter?'selected':''}>${esc(p)}</option>`).join('')}</select>${btn('link:notion','Open Notion','<b>N</b>','soft')}</div>
    ${taskInput()}<div class="scroll grow ${taskView===2?'board':''}">${taskView===1?[...new Set(items.map(t=>t.date))].sort().map(date=>`<div class="group"><small>${fmt(toDate(date),{weekday:'long',month:'short',day:'numeric'})}</small>${items.filter(t=>t.date===date).map(t=>taskRow(t)).join('')}</div>`).join(''):groups}</div>`)
}
const change=()=>{save();render()}
Object.assign(actions,{
  view:i=>{taskView=+i;render()},project:i=>{filter=projects()[i]||'';render()},
  task:i=>{detail=+i;page==='home'?go('tasks'):render()},
  popup:k=>{popup=popup===k?'':k;render()},
  flag:i=>{if(i==='new')draftFlag=(draftFlag+1)%3;else state.tasks[i].flag=(state.tasks[i].flag+1)%3;change()},
  status:i=>setTaskStatus(state.tasks[detail],+i),
  done:i=>{let t=state.tasks[i];setTaskStatus(t,t.status===2?0:2)},
  deleteTask:i=>{state.tasks.splice(i,1);detail=-1;if(!projects().includes(filter))filter='';change()},
  addTask:()=>{
    const project=draftTitle.match(/#(\S+)/)?.[1]||draftProject||filter,title=draftTitle.replace(/#\S+/,'').trim()
    if(!title)return $('[data-field=new]').focus()
    state.tasks.unshift({id:crypto.randomUUID(),title,project,start:draftStart,end:draftEnd,flag:draftFlag,date:page==='home'?day():draftDate,status:0})
    draftTitle=draftStart=draftEnd=draftProject=popup='';detail=-1;draftFlag=0;draftDate=day();change();$('[data-field=new]').focus()
  }
})
document.addEventListener('input',e=>{
  const el=e.target,k=el.dataset.field,v=el.value
  if(k==='new')draftTitle=v
  if(k==='start')draftStart=v
  if(k==='end')draftEnd=v
  if(k==='date'&&v)draftDate=v
  if(k==='project')draftProject=v
  if(el.id==='projectFilter'){filter=v;render()}
  if(page==='tasks'&&state.tasks[detail]){
    const key=({title:'title',projectEdit:'project',due:'date',from:'start',to:'end'})[k]||(el.id==='taskNote'?'note':'')
    if(key&&(v||!['title','date'].includes(key))){state.tasks[detail][key]=v;state.tasks[detail].example=false;save()}
  }
})
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing)return
  if(e.target.dataset.field==='new')actions.addTask()
  if(e.target.id==='eventName')actions.addEvent()
})
let chosen=day(10),month=toDate(day()),symbol=3,eventName=''
const symbols=['briefcase','plane','moon-star','gift','cake','heart','graduation-cap','star']
function calendar(tiny=false){
  const y=month.getFullYear(),m=month.getMonth(),start=new Date(y,m,1).getDay()
  let html=`<div class="cal ${tiny?'tiny':''}"><div class="row spread">${ib('month:-1','Previous month','chevron-left','',11)}<b>${fmt(month,{month:'long',year:'numeric'})}</b>${ib('month:1','Next month','chevron-right','',11)}</div><div class="days">${[...'SMTWTFS'].map(d=>'<small>'+d+'</small>').join('')}${'<span></span>'.repeat(start)}`
  for(let n=1;n<=new Date(y,m+1,0).getDate();n++){
    let date=keyDate(new Date(y,m,n))
    html+=btn('date:'+date,date,n,(date===chosen?'chosen ':'')+(date===day()?'today ':'')+(state.events.some(e=>e.date===date)?'has':''))
  }
  return html+'</div></div>'
}
const sortedEvents=()=>[...state.events].sort((a,b)=>a.date.localeCompare(b.date))
panels.events=()=>card(tag('calendar-days','Pick a date')+calendar(),'calendar')+card(`<div class="row spread">${tag('calendar-clock','Countdowns')}${ib('link:calendar','Open Google Calendar','external-link')}</div>
<div class="col grow scroll">${sortedEvents().map(e=>{
  const diff=dateDiff(e.date),i=state.events.indexOf(e)
  return `<div class="event row" style="--accent:${colors[e.i%6]}"><span class="eventIcon">${icon(symbols[e.i],14)}</span>${btn('date:'+e.date,e.name,'<b class="cut">'+esc(e.name)+'</b><small>'+fmt(toDate(e.date),{weekday:'long',month:'short',day:'numeric'})+'</small>','left col grow')}<b>${diff?Math.abs(diff)+' day'+(Math.abs(diff)===1?'':'s')+(diff<0?' ago':' left'):'Today'}</b>${ib('removeEvent:'+i,'Remove countdown','x','muted',11)}</div>`
}).join('')||'<div class="empty">Pick a day to start your first countdown.</div>'}</div>
<div class="row eventAdd">${ib('symbol','Change event icon',symbols[symbol],'soft',14)}<input id="eventName" class="grow" aria-label="Event name" placeholder="Event name…" value="${esc(eventName)}" maxlength="100"><input type="date" id="eventDate" aria-label="Event date" value="${chosen}">${btn('addEvent','Add countdown','Add','primary chip')}</div>`)
Object.assign(actions,{
  date:d=>{chosen=d;month=toDate(d);page==='widgets'?go('events'):render()},
  month:i=>{month=new Date(month.getFullYear(),month.getMonth()+Number(i),1);render()},
  symbol:()=>{symbol=(symbol+1)%symbols.length;render()},
  addEvent:()=>{if(!eventName.trim())return $('#eventName').focus();state.events.push({date:chosen,name:eventName.trim(),i:symbol});eventName='';change()},
  removeEvent:i=>{state.events.splice(i,1);change()}
})
document.addEventListener('input',e=>{if(e.target.id==='eventName')eventName=e.target.value})
document.addEventListener('change',e=>{if(e.target.id==='eventDate'&&e.target.value)actions.date(e.target.value)})


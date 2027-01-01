// Keep a completion independent of its editable task. Legacy tasks only had due dates.
state.dailyLimits??={}
state.finished??={}
for(const t of state.tasks){
  if(t.id)continue
  t.id=crypto.randomUUID()
  if(!t.example&&t.status===2)
    state.finished[t.id]={date:t.date,title:t.title,dueOnly:true}
}
save()

function setTaskStatus(t,status){
  const record=state.finished[t.id]
  if(status===2&&t.status!==2){
    t.example=false
    if(!record||record.dueOnly)state.finished[t.id]={date:day(),title:t.title}
  }else if(status!==2&&record?.date===day()&&!record.dueOnly){
    delete state.finished[t.id]
  }
  t.status=status
  change()
}

panels.manage=()=>{
  const active=activeHabits()
  const rows=[...active,...state.habits.filter(h=>h.archived)].map(({id,label,goal,key,archived},i)=>
    `<div class="row habitEdit">${icon(key)}
      <input class="grow" data-rename="${id}" aria-label="Rename habit" maxlength="60" value="${esc(label)}">
      <small>${goal} / day</small>
      ${archived?pill('archive:'+id,'Restore'):
        (i?ib('move:'+id+':-1','Move up','chevron-up','soft'):'')+
        (i<active.length-1?ib('move:'+id+':1','Move down','chevron-down','soft'):'')+
        pill('archive:'+id,'Archive')}
    </div>`).join('')
  return card(`<div class="row spread">${tag('circle-check','Manage habits')}${pill('go:progress','History')}</div>
    <form id="newHabit" class="row"><input name="label" aria-label="New habit" placeholder="New habit" maxlength="60" required class="grow">
    <label>Daily goal <input type="number" name="goal" min="1" max="999" required value="1"></label>
    <button class="primary chip">Add</button></form><div class="scroll grow">${rows}</div>`)+
    card(`<h3>Habits</h3><small>Edit a name and press Enter. Use the arrows to change the order on Home.</small>
    <small>Archived habits keep their records in History. Restore them here at any time.</small>
    <div class="grow"></div>${pill('backHabits','Back to habits')}`,'info')
}
document.addEventListener('submit',e=>{
  if(e.target.id!=='newHabit')return
  e.preventDefault()
  const fields=e.target.elements,label=fields.label.value.trim(),goal=fields.goal.valueAsNumber
  if(!label||!e.target.checkValidity())return
  const id=state.habits.length
  state.habits.push({id,label,goal,key:'circle-check'})
  if(state.habitDays[day()])state.habitDays[day()][id]=0
  change()
  $('.manage .scroll').children[activeHabits().length-1].scrollIntoView({block:'nearest'})
})
document.addEventListener('change',e=>{
  if(!e.target.hasAttribute('data-rename'))return
  const h=state.habits.find(h=>h.id===+e.target.dataset.rename)
  e.target.value=h.label=e.target.value.trim()||h.label
  save()
})
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.hasAttribute('data-rename'))e.target.blur()
})
actions.backHabits=()=>{go('home');$('.home .strip').scrollLeft=$('.home .strip').scrollWidth}
actions.archive=id=>{
  const h=state.habits.find(h=>h.id===+id)
  h.archived=!h.archived
  change()
}
actions.move=(id,dir)=>{
  const list=state.habits,active=activeHabits(),i=active.findIndex(h=>h.id===+id)
  const a=list.indexOf(active[i]),b=list.indexOf(active[i+Number(dir)])
  if(a<0||b<0)return
  ;[list[a],list[b]]=[list[b],list[a]]
  change()
  $('.manage .scroll').children[i+Number(dir)].scrollIntoView({block:'nearest'})
}

const periods=['Day','Week','Month','Year']
const metrics=['Prayers','Habits','Tasks','Screen time']
const accents=['#a7ff27',colors[1],'#ff4084',colors[0]]
let cursor=day(),period=1,metric=0

function periodStart(date,unit,offset=0){
  const d=toDate(date)
  if(unit===0)d.setDate(d.getDate()+offset)
  if(unit===1)d.setDate(d.getDate()-(d.getDay()+6)%7+offset*7)
  if(unit===2)d.setMonth(d.getMonth()+offset,1)
  if(unit===3)d.setFullYear(d.getFullYear()+offset,0,1)
  return keyDate(d)
}
function historyDays(start,end){
  const days={},today=day()
  function at(date){
    return days[date]??={date,rows:[[],[],[],[]]}
  }
  const inRange=d=>d>=start&&d<end&&d<=today
  for(const [date,keys] of Object.entries(state.checks)){
    if(!inRange(date))continue
    const prayers=at(date).rows[0]
    for(const i of [0,2,3,4,5])prayers.push([prayerNames[i],Number(keys.includes('p'+i)),1])
  }
  for(const [date,values] of Object.entries(state.habitDays)){
    if(!inRange(date))continue
    for(const h of state.habits){
      if(values[h.id]!=null)at(date).rows[1].push([h.label+(h.archived?' · archived':''),values[h.id],h.goal])
    }
  }
  for(const record of Object.values(state.finished)){
    if(inRange(record.date))at(record.date).rows[2].push([record.title,1,1,record.dueOnly])
  }
  for(const t of state.tasks){
    if(!t.example&&!state.finished[t.id]&&inRange(t.date))at(t.date).rows[2].push([t.title,0,1])
  }
  for(const [date,apps] of Object.entries(state.screenDays)){
    if(inRange(date))at(date).rows[3]=Object.entries(apps)
  }
  return Object.values(days).sort((a,b)=>b.date.localeCompare(a.date))
}

// Unknown days stay out of the denominator. Screen time uses only known daily limits.
function summary(days,index){
  let done=0,total=0,seconds=0,logged=0
  for(const {date,rows} of days){
    const entries=rows[index]
    if(!entries.length)continue
    logged++
    if(index===3){
      const used=totalFor(date),limit=state.dailyLimits[date]
      seconds+=used
      if(limit){total++;done+=Number(used<limit*60)}
    }else{
      total+=entries.length
      done+=entries.filter(([,value,goal])=>value>=goal).length
    }
  }
  const pct=total?percent(done,total):null
  const score=total?done+'/'+total+' · '+pct+'%':'—'
  return {seconds,logged,total,done,pct,label:index===3&&logged?durationLabel(seconds):score}
}
function historyChart(start,end,days){
  const unit=period===3?2:0,groups=[]
  for(let d=start;d<end;d=periodStart(d,unit,1)){
    const next=periodStart(d,unit,1)
    const result=summary(days.filter(row=>row.date>=d&&row.date<next),metric)
    const label=unit===2?fmt(toDate(d),{month:'short'}):period===1?fmt(toDate(d),{weekday:'short'}):+d.slice(-2)
    groups.push({d,label,result})
  }
  const max=metric===3?Math.max(1,...groups.map(g=>g.result.seconds)):100
  return `<div class="row" style="height:62px;gap:2px">${groups.map(({d,label,result:r})=>{
    const height=r.logged?Math.max(2,Math.round(45*(metric===3?r.seconds:r.pct)/max)):0
    const contents=`<i style="background:${accents[metric]};height:${height}px"></i><small>${label}</small>`
    return btn('drill:'+d+':'+unit,d+' · '+(r.logged?r.label:'No records'),contents,'bucket col')
  }).join('')}</div>`
}
function historyDetail(days){
  const html=[]
  for(const {date,rows} of days){
    if(!rows[metric].length)continue
    const s=summary([{date,rows}],metric)
    if(period){
      html.push(btn('drill:'+date+':0','View '+date,`<span>${date}</span><small>${s.label}</small>`,'row entry spread'))
    }else{
      for(const [label,n,goal,legacy] of rows[metric]){
        const value=metric===3?durationLabel(n)+' · '+percent(n,s.seconds)+'%':metric===1?n+'/'+goal:n?'Done':'Open'
        html.push(`<div class="row spread entry"><span class="cut">${esc(label)}</span><small>${legacy?'Due date only · ':''}${value}</small></div>`)
      }
      if(metric===0){
        const keys=state.checks[date]
        const units=keys.reduce((n,k)=>n+(k.startsWith('r')?Number(k.at(-1)):0),0)
        const extra=[units&&'Rawatib '+units+'/12',keys.includes('m0')&&'Quran',keys.includes('m1')&&'Morning dhikr'].filter(Boolean)
        if(extra.length)html.push('<small>'+extra.join(' · ')+'</small>')
      }
    }
  }
  return html.join('')||'<div class="empty">No records for this period</div>'
}
panels.progress=()=>{
  const start=periodStart(cursor,period),end=periodStart(cursor,period,1)
  const days=historyDays(start,end),stats=metrics.map((_,i)=>summary(days,i))
  const title=[cursor,start+' – '+periodStart(end,0,-1),fmt(toDate(start),{month:'long',year:'numeric'}),start.slice(0,4)+' summary'][period]
  const s=stats[metric]
  let caption=s.logged+' recorded day'+(s.logged===1?'':'s')
  if(metric===3&&s.total)caption+=' · '+s.done+'/'+s.total+' days under limit ('+s.pct+'%)'
  if(metric===2&&days.some(d=>d.rows[2].some(r=>r[3])))caption+=' · Older tasks use due dates'
  return card(`<div class="row spread"><h3>Progress History</h3>${pill('go:home','Home')}</div>
    <div class="seg">${periods.map((p,i)=>pill('period:'+i,p,period===i)).join('')}</div>
    ${metrics.map((m,i)=>btn('metric:'+i,m,`<span style="color:${accents[i]}">${m}</span><b>${stats[i].label}</b>`,metric===i?'on':'')).join('')}`,'summary info')+
    card(`<div class="row">${ib('shift:-1','Previous '+periods[period],'chevron-left','soft')}<b>${title}</b>${ib('shift:1','Next '+periods[period],'chevron-right','soft')}
      <input type="date" class="right" id="historyDate" aria-label="Jump to date" min="1000-01-01" max="${day()}" value="${cursor}">${pill('drill:'+day()+':0','Today')}</div>
      <div class="row spread"><b style="color:${accents[metric]}">${metrics[metric]}</b><small>${caption}</small></div>
      ${period?historyChart(start,end,days):bar(metric===3?percent(s.seconds,(state.dailyLimits[start]||0)*60):s.pct,accents[metric])}
      <div class="scroll col grow">${historyDetail(days)}</div>`)
}
actions.metric=i=>{metric=+i;render()}
actions.period=i=>{period=+i;render()}
actions.shift=n=>{
  const target=periodStart(cursor,period,+n)
  if(target<=day()&&target>='1000-01-01'){cursor=target;render()}
}
actions.drill=(d,i)=>{if(d<=day()){cursor=d;period=+i;render()}}
document.addEventListener('change',e=>{
  if(e.target.id==='historyDate'&&e.target.value>='1000-01-01'&&e.target.value<=day())actions.drill(e.target.value,period)
})

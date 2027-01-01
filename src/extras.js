// IDs 0–2 are the original daily array slots. Reordering never moves a count.
state.habits??=[
  {id:0,label:'Water',goal:8,key:'droplet'},
  {id:1,label:'Exercise',goal:1,key:'check'},
  {id:2,label:'Reading',goal:1,key:'book-open'}
]
const activeHabits=()=>state.habits.filter(h=>!h.archived)
state.habitDays??={}
state.screenDays??={}
state.limit??=240
state.measure??=true
state.translucentHome??=false
let weekOffset=0,screenIndex=0
const counts=d=>state.habitDays[d]||{}
function habitCard(){
  const items=counts(day()),habits=activeHabits()
  const rows=habits.map(({label,goal,key,id:i})=>{
    const c=[colors[1],colors[0],colors[4]][i]||colors[i%colors.length]
    let streak=0
    for(let j=items[i]>=goal?0:1;counts(day(-j))[i]>=goal;j++)streak++
    const values=Array.from({length:7},(_,n)=>counts(day(n-6))[i]||0)
    return `<div class="row habit" style="--hue:${c}">${ib('habit:'+i,label+' · Add one',key,items[i]>=goal?'completed':'',14)}
      <div class="grow"><b class="cut">${esc(label)}</b><small>${items[i]||0}/${goal} · ${streak}d streak</small></div>
      ${ib('undoHabit:'+i,'Subtract one','minus','muted',10)}${graph(values,c,81,25,goal)}</div>`
  }).join('')
  const done=habits.filter(h=>items[h.id]>=h.goal).length
  return card(`<div class="row">${tag('circle-check','Habits')}${ib('go:manage','Manage habits','square-pen','muted',11)}<small class="right">${done}/${habits.length}</small></div><div class="scroll col grow" id="habitList">${rows||pill('go:manage','Add a habit')}</div>`,'habits')
}
function adjustHabit(i,n){
  const habits=activeHabits(),h=habits.find(h=>h.id===+i)
  if(!h)return
  const v={...counts(day())}
  for(const habit of habits)v[habit.id]??=0
  v[i]=clamp(v[i]+n,0,h.goal)
  state.habitDays[day()]=v;save()
  const top=$('#habitList').scrollTop
  $('.habits').outerHTML=habitCard()
  $('#habitList').scrollTop=top
}
const totalFor=d=>Object.values(state.screenDays[d]||{}).reduce((a,b)=>a+b,0)
const durationLabel=s=>s>=3600?Math.floor(s/3600)+'h '+Math.floor(s%3600/60)+'m':s>=60?Math.floor(s/60)+'m':Math.floor(s)+'s'
function screenContent(full){
  const dates=Array.from({length:7},(_,i)=>day(weekOffset*7+i-6))
  const selected=full?dates[screenIndex+6]:day()
  const entries=Object.entries(state.screenDays[selected]||{}).sort((a,b)=>b[1]-a[1])
  const appList=entries.slice(0,full?undefined:4).map(([name,n],i)=>`<div class="appLine"><div class="row spread"><b class="cut">${esc(name)}</b><small>${durationLabel(n)}</small></div>${bar(percent(n,entries[0][1]),[colors[3],colors[1],colors[2],colors[0]][i%4])}</div>`).join('')
  const week=full?dates:Array.from({length:7},(_,i)=>day(i-6))
  const values=week.map(totalFor),limit=state.limit*60,max=Math.max(limit,...values)
  const chart=week.map((date,i)=>btn(full?'selectDay:'+i:'go:screen',date+' · '+durationLabel(values[i]),`<i style="height:${Math.max(2,values[i]/max*100)}%;background:${values[i]>=limit?'#ff5362':date===selected?'var(--green)':'#ffffff55'}"></i><small>${fmt(toDate(date),{weekday:'narrow'})}</small>`)).join('')
  const used=totalFor(selected),remaining=limit-used
  const past=Object.keys(state.screenDays).filter(d=>d<selected).sort().slice(-7)
  const diff=used-past.reduce((sum,d)=>sum+totalFor(d),0)/past.length
  return `<div class="useSummary col">${tag('timer','Screen Time')}<small>${selected===day()?'Today':selected}</small>
    ${btn('go:screen','View Screen Time','<strong>'+durationLabel(used)+'</strong>','left')}
    ${bar(percent(used,limit),remaining>600?'var(--green)':'var(--gold)')}
    <small>${durationLabel(Math.abs(remaining))} ${remaining<0?'over':'left'}</small>
    ${full&&past.length?'<span class="gold">'+durationLabel(Math.abs(diff))+(diff>0?' above':' below')+' usual</span>':''}</div>
    <div class="col grow">${full?`<div class="row spread">${ib('week:-1','Previous week','chevron-left')}${week.filter((d,i)=>state.screenDays[d]&&values[i]<limit).length} of 7 days under limit${ib('week:1','Next week','chevron-right')}</div>`:''}
    <div class="bars row"><span style="bottom:calc(${limit/max*100}% + ${15*(1-limit/max)}px)"></span>${chart}</div></div>
    <div class="apps col">${btn('go:screen','Edit daily limit','Limit '+durationLabel(limit),'chip green')}<div class="scroll">${appList||'<small>'+(!state.measure?'Paused':'No activity yet')+'</small>'}</div></div>`
}
const screenCard=()=>card(screenContent(false),'useCard')
panels.screen=()=>`<div class="useCard detailed">${screenContent(true)}</div><div class="row center">${pill('go:home','Home')}${pill('tracking',state.measure?'Pause tracking':'Resume tracking')}${ib('limit:-15','Reduce limit','minus','soft')}<b>Daily limit · ${durationLabel(state.limit*60)}</b>${ib('limit:15','Increase limit','plus','soft')}<small>Alerts 10 min before and at your limit</small></div>`
function refreshUsage(){
  if(!open)return
  if(page==='home'&&$('.useCard'))$('.useCard').innerHTML=screenContent(false)
  if(page==='screen'){
    const y=$('.apps .scroll').scrollTop
    $('.detailed').innerHTML=screenContent(true)
    $('.apps .scroll').scrollTop=y
  }
}
function account(name,n,today=day()){
  const apps=state.screenDays[today]??={},before=totalFor(today)
  state.dailyLimits[today]=state.limit
  apps[name]=(Object.hasOwn(apps,name)?apps[name]:0)+n
  for(const minutes of [state.limit-10,state.limit]){
    if(before<minutes*60&&before+n>=minutes*60)call('alert',minutes===state.limit?'Daily screen time limit reached':'10 minutes of screen time left')
  }
  save();refreshUsage()
}
let lastSample=now()
setInterval(async()=>{
  const end=new Date(),delta=Math.round((+end-lastSample)/1000);lastSample=+end
  if(!state.measure||delta>10)return
  const appName=await call('foreground')
  if(state.measure&&appName&&!['LockApp','LogonUI','Idle'].includes(appName)){
    const midnight=new Date(end).setHours(0,0,0,0)
    const todaySeconds=Math.min(delta,Math.round((end-midnight)/1000))
    if(delta>todaySeconds)account(appName,delta-todaySeconds,keyDate(new Date(midnight-1)))
    if(todaySeconds)account(appName,todaySeconds,keyDate(end))
  }
},5000)
Object.assign(actions,{
  habit:i=>adjustHabit(i,1),undoHabit:i=>adjustHabit(i,-1),
  week:n=>{weekOffset=clamp(weekOffset+Number(n),-520,0);screenIndex=0;render()},
  selectDay:i=>{screenIndex=Number(i)-6;render()},
  limit:n=>{state.limit=clamp(state.limit+Number(n),15,1440);change()},
  tracking:()=>{state.measure=!state.measure;change()},
  more:()=>{let strip=$('.home .strip');strip.scrollTo({left:strip.scrollLeft>100?0:strip.scrollWidth,behavior:state.reduce?'instant':'smooth'})}
})
let videoWidth=432,videoTimer,videoVisible=false
function videoURL(query){
  const s=query.trim()
  const id=s.match(/^(?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtu\.be\/|youtube\.com\/(?:shorts\/|embed\/|live\/|watch\?(?:[^#]*&)?v=))([\w-]{11})(?:[?&#/]|$)/i)?.[1]
  return 'https://www.youtube.com/'+(id?'watch?v='+id:s?'results?search_query='+encodeURIComponent(s):'')
}
function showVideo(dest){
  const box=$('#videoBox')?.getBoundingClientRect()
  if(!box||!open||page!=='video')return
  videoVisible=true
  call('youtube',dest,{x:Math.round(box.left),y:Math.round(box.top),width:Math.round(box.width),height:Math.round(box.height)})
}
function videoLayout(){
  clearTimeout(videoTimer)
  if(open&&page==='video')videoTimer=setTimeout(()=>showVideo(videoVisible?null:videoURL('')),state.reduce?20:465)
  else if(videoVisible){videoVisible=false;call('youtube',null,null)}
}
panels.video=()=>`<div class="row">${ib('backVideo','Back','chevron-left')}<input id="videoQuery" class="grow" aria-label="Search YouTube or paste a link" placeholder="Search YouTube or paste a link and press Enter">${ib('findVideo','Search','search')}${ib('videoHome','YouTube home','house')}${ib('resizeVideo:-1','Smaller','minus')}${ib('resizeVideo:1','Larger','plus')}</div><div class="grow center col" id="videoBox">Opening YouTube…</div>`
Object.assign(actions,{
  findVideo:()=>showVideo(videoURL($('#videoQuery').value)),backVideo:()=>showVideo('back'),
  videoHome:()=>showVideo(videoURL('')),
  resizeVideo:n=>{videoWidth=clamp(videoWidth+96*n,336,624);shape()}
})
document.addEventListener('keydown',e=>{if(e.target.id==='videoQuery'&&e.key==='Enter')actions.findVideo()})


'use strict'
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)]
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=(name,size=13,fill=false)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" fill="${fill?'currentColor':'none'}">${glyphs[name]||''}</svg>`
const btn=(action,label,content,cls='')=>`<button data-a="${esc(action)}" aria-label="${esc(label)}" data-tip="${esc(label)}" class="${cls}">${content}</button>`
const ib=(a,title,name,cls='',s=13)=>btn(a,title,icon(name,s),cls)
const pill=(a,title,active=false)=>btn(a,title,esc(title),'chip '+(active?'on':''))
const tag=(i,text)=>`<span class="row muted">${icon(i,12)}${esc(text)}</span>`
const card=(html,cls='')=>`<section class="card ${cls}">${html}</section>`
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
const pad=n=>String(n).padStart(2,'0')
const fmt=(date,opt)=>new Date(date).toLocaleDateString('en-US',opt)
const hm=d=>d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).split(' ')[0]
const day=(offset=0)=>{let d=new Date();d.setDate(d.getDate()+offset);return keyDate(d)}
const keyDate=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
const toDate=s=>new Date(s+'T12:00:00')
const dateDiff=s=>Math.round((toDate(s)-toDate(day()))/86400000)
const now=()=>Date.now()
const elapsed=ms=>ms<60000?'Just now':ms<36e5?Math.floor(ms/60000)+'m ago':ms<864e5?Math.floor(ms/36e5)+'h ago':Math.floor(ms/864e5)+'d ago'
const pretty=s=>{s=Math.max(0,Math.floor(s)||0);return (s>=3600?Math.floor(s/3600)+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)}
const colors=['#ffac27','#289aff','#3ae562','#ff4278','#b183ff','#4bd6de']
const tabs=[
 ['home','Home','house',1298,190],['tasks','Tasks','list-checks',898,318],['ai','AI activity','sparkles',898,240],
 ['events','Countdowns','calendar-clock',898,276],['media','Now playing','audio-lines',898,240],['timer','Timer','timer',898,218],
 ['files','Files','inbox',898,190],['downloads','Recent downloads','circle-arrow-down',898,198],['clips','Clipboard','clipboard',898,186],
 ['notes','Quick notes','sticky-note',898,176],['system','System monitor','gauge',898,168],['widgets','Widgets','layout-grid',1116,204]
]
const panels={},actions={},stage=$('#stage'),main=$('main'),nav=$('nav'),audio=$('#audio')
const initial={
  hover:true,reduce:false,delay:580,scale:1,lat:30.0444,lon:31.2357,method:'Egyptian',hanafi:false,alert:true,
  adhanVolume:.65,history:false,activity:false,checks:{},tasks:[],events:[],notes:[''],files:[],dhikr:[0,0,0],phrase:0,
  focus:25,short:5,long:15,interval:4,sessions:4,goal:120,today:{},volume:.65,surah:2,station:0
}
const state={...initial,...JSON.parse(localStorage.getItem('notch')||'{}')}
let restoring=false
const save=()=>{if(!restoring)localStorage.setItem('notch',JSON.stringify(state))}
let page='home',open=false,pinned=false,over=false,dragging=false,busy=0,scale=1,leaveId,enterId,noticeId,tipId,extra=0
const call=async(...args)=>{try{return await desktop.call(...args)}catch(e){toast(e.message.split('Error: ').pop());return undefined}}
async function modal(...args){
  busy++
  try{return await call(...args)}finally{busy--;leave()}
}
function toast(s){
  const el=$('#notice')
  el.textContent=s;el.classList.add('show')
  clearTimeout(noticeId);noticeId=setTimeout(()=>el.classList.remove('show'),3100)
}
function ring(p,c,size=40,body=''){
  p=clamp(p||0,0,100)
  return `<span class="ring" style="width:${size}px;height:${size}px;color:${c}"><svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="17" opacity=".19"/><circle cx="21" cy="21" r="17" pathLength="100" stroke-dasharray="${p} 100"/></svg><b>${body}</b></span>`
}
let chartId=0
function graph(values,c,w=85,h=24,max=100){
  const id='graph'+chartId++
  const pts=values.map((v,i)=>[2+i*(w-5)/Math.max(1,values.length-1),h-4-(h-7)*clamp(v/max,0,1)])
  let d='M'+pts[0].join(' ')
  pts.slice(1).forEach(([x,y],i)=>{let [px,py]=pts[i],m=(px+x)/2;d+=` C${m} ${py},${m} ${y},${x} ${y}`})
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${c}" stop-opacity=".45"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${w-3} ${h} L2 ${h} Z" fill="url(#${id})"/><path d="${d}" stroke="${c}" stroke-width="1.65" fill="none"/><circle cx="${w-3}" cy="${pts.at(-1)[1]}" r="2.2" fill="${c}"/></svg>`
}
function percent(a,b){return b?Math.round(a/b*100):0}
function weekly(fn,c){
  let values=Array.from({length:7},(_,i)=>fn(day(i-6)))
  const avg=Math.round(values.reduce((a,b)=>a+b,0)/7)
  return `<div class="weekly"><div class="row spread">${ring(values[6],c,35)}<div><strong style="color:${c}">${values[6]}%</strong><small>Week ${avg}%</small></div></div>${graph(values,c,92,30)}<div class="row spread">${values.map((_,i)=>'<small>'+fmt(toDate(day(i-6)),{weekday:'narrow'})+'</small>').join('')}</div></div>`
}
function bar(percent,color){return `<div class="bar"><i style="width:${clamp(percent,0,100)}%;background:${color}"></i></div>`}
function controls(){
  $('#tools').innerHTML=(page==='home'?ib('more','Habits & Screen Time','chevron-right')+ib('go:progress','Progress History','chart-no-axes-column')+ib('go:screen','Screen Time','timer')+ib('go:video','YouTube','square-play'):'')+ib('pin',pinned?'Unpin':'Keep open',pinned?'pin-off':'pin',pinned?'active':'')+ib('close','Collapse · Esc','chevron-up')+ib('go:settings','Settings','settings')
  $('#badge').textContent=state.files.length||''
}
function shape(){
  const tab=page==='screen'?[0,0,0,780,269]:page==='video'?[0,0,0,videoWidth,Math.round((videoWidth-30)*9/16)+78]:tabs.find(t=>t[0]===page)||[0,0,0,898,page==='drop'?190:284]
  scale=Math.min(state.scale,(innerWidth-22)/1298,430/380)
  const calling=open&&page==='prayerCall'
  if(calling)[tab[3],tab[4]]=callSize()
  const width=open?tab[3]:(extra?350:232),height=open?tab[4]:27
  stage.style.setProperty('--w',width+'px')
  stage.style.setProperty('--h',height+'px')
  stage.style.setProperty('--s',scale)
  stage.style.setProperty('--target',tab[3]+'px')
  stage.style.setProperty('--tall',tab[4]+'px')
  stage.classList.toggle('open',open)
  for(const el of [main,nav,$('header')])el.inert=!open
  stage.classList.toggle('reduce',state.reduce)
  stage.classList.toggle('glass',state.translucentHome)
  videoLayout()
  desktop.region(width*scale,height*scale,open&&!calling)
}
function render(){
  if(!open)return
  const left=$('.home .strip')?.scrollLeft||0
  const scroll=$$('.scroll').map(el=>el.scrollTop)
  main.innerHTML=panels[page]()
  $$('.scroll').forEach((el,i)=>el.scrollTop=scroll[i]||0)
  if(left&&page==='home')$('.home .strip').scrollLeft=left
  controls();tick()
}
function go(name){
  if(name!=='prayerCall'&&page==='prayerCall'&&open)dismissCall()
  clearTimeout(leaveId);clearTimeout(enterId);hideTip()
  const prev=tabs.findIndex(t=>t[0]===page),idx=tabs.findIndex(t=>t[0]===name)
  const first=!open
  page=name;open=true;shape()
  nav.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',i===idx))
  $('#slide').style.cssText=`transform:translateX(${Math.max(idx,0)*33.33}px);opacity:${idx>=0?1:0}`
  main.className=name;render()
  if(!state.reduce){
    main.getAnimations().forEach(a=>a.cancel())
    main.animate([{opacity:0,transform:`translateX(calc(-50% + ${first?0:(idx-prev)*3}px)) translateY(-5px) scale(.966)`,filter:'blur(4px)'},{opacity:1,transform:'translateX(-50%)',filter:'blur(0px)'}],{duration:first?355:265,easing:'cubic-bezier(.2,.75,.2,1)'})
  }
  refresh()
}
function close(){
  if(!open)return
  if(page==='prayerCall')dismissCall()
  clearTimeout(enterId);clearTimeout(leaveId);hideTip()
  document.activeElement?.blur()
  open=pinned=false;dragging=false;compact();shape()
}
function leave(){
  clearTimeout(leaveId)
  if(page==='prayerCall')return
  if(!over&&!pinned&&!dragging&&!busy&&open)leaveId=setTimeout(()=>{if(!over&&!busy&&!pinned&&!dragging&&!document.activeElement.matches('input,textarea,select'))close()},state.delay)
}
function hideTip(){clearTimeout(tipId);$('#tip').classList.remove('show')}
function tip(b){
  hideTip()
  if(!b||!open)return
  tipId=setTimeout(()=>{
    const t=$('#tip'),r=b.getBoundingClientRect()
    t.textContent=b.dataset.tip
    t.style.left=clamp((r.x+r.width/2-innerWidth/2)/scale,-555,555)+'px'
    t.style.top=(r.bottom/scale+6)+'px'
    t.classList.add('show')
  },410)
}
Object.assign(actions,{
  close,go,pin:()=>{pinned=!pinned;controls();leave()},
  quit:()=>call('quit'),link:k=>call('link',k)
})
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');hideTip()
  if(b){let [key,...params]=b.dataset.a.split(':');actions[key]?.(...params)}
})
document.addEventListener('mouseover',e=>tip(e.target.closest('[data-tip]')))
document.addEventListener('mouseout',hideTip)
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')close()
  if(e.ctrlKey&&e.key==='Tab'){
    e.preventDefault()
    go(tabs[(tabs.findIndex(t=>t[0]===page)+(e.shiftKey?11:1))%12][0])
  }
})
document.addEventListener('focusout',leave)
window.addEventListener('blur',()=>{if(!busy){document.activeElement?.blur();leave()}})
window.addEventListener('resize',shape)
document.addEventListener('wheel',e=>{
  const strip=e.target.closest('.strip')
  if(strip&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&!e.target.closest('.scroll'))strip.scrollBy({left:e.deltaY*2,behavior:'smooth'})
},{passive:true})
$('#mini').onclick=()=>go(prayerCall?'prayerCall':'home')
nav.insertAdjacentHTML('beforeend',tabs.map(([key,name,i])=>btn('go:'+key,name,icon(i,12,['house','layout-grid'].includes(i))+(key==='files'?'<em id="badge"></em>':''))).join(''))
desktop.listen((key,value)=>{
  if(key==='hover'){
    over=value;clearTimeout(enterId);clearTimeout(leaveId)
    if(over&&!open&&state.hover)enterId=setTimeout(()=>{if(over&&!open)go('home')},125)
    if(!over){hideTip();leave()}
  }
  if(key==='videoError')toast('Could not load YouTube. Check your connection.')
  if(key==='show')go(value)
  if(key==='welcome'&&!open){go('home');leaveId=setTimeout(()=>{if(!over&&!pinned)close()},6500)}
  if(key==='toggle')open?close():go('home')
  if(key==='clip'&&state.history)addClip(value)
  if(key==='awake'){awake=0;if(page==='widgets')render()}
})

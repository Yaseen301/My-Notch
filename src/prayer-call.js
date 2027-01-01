// Bundled fallback by Adam-synagda, CC0. https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg
const prayerSound=new URLSearchParams(location.search).get('prayerSound')
const callAudio=new Audio(prayerSound||'prayer-call.ogg')
const arabicPrayers=['الْفَجْرِ','','الظُّهْرِ','الْعَصْرِ','الْمَغْرِبِ','الْعِشَاءِ']
let prayerCall=null

function checkPrayerCall(times){
  if(!state.alert||restoring)return
  const due=times.find(p=>arabicPrayers[p.i]&&now()>=p.at&&now()-p.at<60000)
  if(!due)return
  const date=keyDate(due.at),key='prayerCall'+due.i
  if(localStorage[key]===date)return
  localStorage[key]=date
  ringPrayer(due.i,date,false)
}
function showCall(){
  call('prayerCall')
  go('prayerCall')
}
function ringPrayer(i,date,preview){
  stopCall()
  prayerCall={i,date,preview,phase:'ring',started:now()}
  showCall()
  callAudio.volume=state.adhanVolume
  callAudio.play().catch(e=>{
    if(e.name!=='AbortError'&&$('#callStatus'))$('#callStatus').textContent='Audio unavailable'
  })
}
function stopCall(){
  callAudio.pause()
  callAudio.currentTime=0
  prayerCall=null
  localStorage.removeItem('prayerCountdown')
}
function dismissCall(){
  // Minimize a real countdown without losing its confirmation.
  if(prayerCall?.phase!=='timer'||prayerCall.preview)stopCall()
}
function restorePrayerCall(){
  const raw=localStorage.prayerCountdown
  if(!raw)return
  const saved=JSON.parse(raw)
  if(saved.until<now()-86400000||!state.alert)return stopCall()
  prayerCall=saved
  if(saved.until<=now())callTick()
  else showCall()
}
function callTime(){return pretty(Math.ceil((prayerCall.until-now())/1000))}
function callTick(){
  if(!prayerCall)return
  if(prayerCall.phase==='ring'&&now()-prayerCall.started>180000)return close()
  if(prayerCall.phase!=='timer')return
  if(now()>=prayerCall.until){
    prayerCall.phase='confirm'
    showCall()
  }else if(open&&page==='prayerCall')$('#callTime').textContent=callTime()
}
desktop.listen(key=>{
  if(key==='resume'){
    updatePrayer(true)
    callTick()
  }
})
actions.previewCall=()=>{
  if(prayerCall)return showCall()
  ringPrayer(3,day(),true)
}
actions.acceptCall=()=>{
  const c=prayerCall
  if(c?.phase!=='ring')return
  callAudio.pause()
  c.phase='timer'
  c.until=now()+300000
  if(!c.preview)localStorage.prayerCountdown=JSON.stringify(c)
  showCall()
}
actions.skipCall=()=>{
  if(prayerCall?.preview&&prayerCall.phase==='timer'){prayerCall.until=now();callTick()}
}
actions.confirmCall=()=>{
  const c=prayerCall
  if(c?.phase!=='confirm')return
  if(!c.preview){
    const keys=state.checks[c.date]??=[],key='p'+c.i
    if(!keys.includes(key)){keys.push(key);save()}
  }
  close()
}
function callSize(){
  return prayerCall.phase==='ring'?[374,213]:prayerCall.phase==='timer'?[328,84]:[320,152]
}
function callButton(yes,confirm){
  const label=yes?(confirm?'نعم':'هصلي الآن'):'لاحقًا'
  const phone='<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M5 2h2a2 2 0 0 1 2 1.6l.8 3.5a2 2 0 0 1-.6 1.9L7.7 10.4a16 16 0 0 0 5.9 5.9l1.4-1.5a2 2 0 0 1 1.9-.6l3.5.8a2 2 0 0 1 1.6 2v2a3 3 0 0 1-3.3 3A19 19 0 0 1 2 5.3 3 3 0 0 1 5 2"/></svg>'
  return `<button data-a="${yes?(confirm?'confirmCall':'acceptCall'):'close'}" class="${yes?'answer':'later'}"><span>${confirm?icon(yes?'check':'x',22):phone}</span>${label}</button>`
}
panels.prayerCall=()=>{
  const {i,phase,preview}=prayerCall
  const heading=`<div id="callStatus" dir="ltr">${preview?'Preview · ':''}${prayerNames[i]}</div>`
  if(phase==='timer')return `<div lang="ar" dir="rtl" class="row">
    <div>${heading}<strong>حَيَّ عَلَى الصَّلَاةِ</strong></div>
    <b dir="ltr" id="callTime">${callTime()}</b>
    ${preview?pill('skipCall','Skip'):ib('close','Minimize','chevron-up','soft')}</div>`
  const confirm=phase==='confirm'
  return `<div lang="ar" dir="rtl" role="status">${heading}
    <strong>${confirm?'تمّت الصلاة؟':'حَانَ وَقْتُ صَلَاةِ '+arabicPrayers[i]}</strong>
    ${confirm?'':`<div class="verses"><div>فَإِنَّ الْجَنَّةَ هِيَ الْمَأْوَىٰ</div><div>فَإِنَّ الْجَحِيمَ هِيَ الْمَأْوَىٰ</div></div>`}
    <div class="row center">${callButton(true,confirm)}${callButton(false,confirm)}</div></div>`
}

const timerNames=['Timer','Pomodoro','Stopwatch']
let mode=1,minute=10,running=false,mark=0,seconds=1500,phase='Focus',round=1,laps=[]
const daily=()=>state.today[day()]||{minutes:0,count:0}
const duration=()=>mode===2?0:60*(mode===0?minute:state[phase==='Focus'?'focus':phase==='Short break'?'short':'long'])
const timeLeft=()=>running?seconds+(now()-mark)/1000*(mode===2?1:-1):seconds
const timeString=()=>pretty(mode===2?Math.floor(timeLeft()):Math.ceil(timeLeft()))
const timerOpts=[['short','Short break',1,30],['long','Long break',1,60],['interval','Long break after',1,12],['sessions','Sessions',1,16],['goal','Daily goal',5,720]]
function timerFinish(skip=false){
  if(mode===2)return
  running=false
  if(mode===1){
    if(phase==='Focus'){
      if(!skip){
        const today=daily();today.minutes+=state.focus;today.count++;state.today[day()]=today;save()
      }
      if(round>=state.sessions){round=1;phase='Focus'}
      else phase=round%state.interval===0?'Long break':'Short break'
    }else{round++;phase='Focus'}
  }
  seconds=duration()
  if(!skip)call('alert',mode===0?'Time’s up':phase==='Focus'&&round===1?'Focus sessions complete':'Next up · '+phase)
  if(page==='timer')render()
}
function marks(){
  let min=mode===1?5:1,max=60,n=mode===1?state.focus:minute
  return `<div class="ruler ${mode===2?'watch':''}">${Array.from({length:max-min+1},(_,j)=>`<span class="${(j+min)%5===0?'major':''}" data-n="${j+min}"><small>${(j+min)%5===0?j+min:''}</small></span>`).join('')}<i id="pointer"></i>${mode===2?'':`<input aria-label="Minutes" id="minutes" type="range" min="${min}" max="60" value="${n}" ${running||phase!=='Focus'?'disabled':''}>`}</div>`
}
panels.timer=()=>card(`<div class="row">${btn('run',running?'Pause':'Start',running?'Pause':'Start','start chip')}
${ib('reset','Reset','rotate-ccw','soft')}${mode===1?ib('skip','Skip interval','skip-forward','soft'):mode===2?pill('lap','Lap'):''}
<span class="right gold">${mode===1?phase+' · '+round+'/'+state.sessions:''}</span>
${timerNames.map((t,i)=>btn('mode:'+i,t,t,'mode '+(i===mode?'current':''))).join('')}</div>
<div class="row grow" style="gap:20px">${marks()}<b id="timerText" class="num"></b></div>
<div class="row spread"><div class="col" style="width:135px"><small>Today</small><b>${daily().minutes} min · ${daily().count} sessions</b>${bar(percent(daily().minutes,state.goal),colors[0])}</div>
${mode===2?'<div class="row strip grow">'+laps.map((v,i)=>pill('lap','Lap '+(laps.length-i)+' · '+v)).join('')+'</div>':timerOpts.slice().reverse().map(([k,title])=>`<div class="col center"><small>${title}</small><div class="row gold">${ib('adjust:'+k+':-1','Decrease '+title,'minus','soft',10)}<b>${state[k]}${['goal','short','long'].includes(k)?'m':''}</b>${ib('adjust:'+k+':1','Increase '+title,'plus','soft',10)}</div></div>`).join('')}</div>`,'timecard')
function timerTick(){
  if(running&&mode!==2&&timeLeft()<=0)timerFinish()
  if(!open||page!=='timer')return
  $('#timerText').textContent=timeString()
  const low=mode===1?5:1,value=mode===2?1+timeLeft()%60:Math.ceil(timeLeft()/60)
  $('#pointer').style.left=clamp(100*(value-low)/(60-low),0,100)+'%'
  $$('.ruler span').forEach(s=>s.classList.toggle('lit',Number(s.dataset.n)<=value))
}
Object.assign(actions,{
  mode:i=>{if(mode!==+i){mode=+i;actions.reset()}},
  run:()=>{seconds=timeLeft();mark=now();running=!running;render()},
  reset:()=>{running=false;phase='Focus';round=1;laps=[];seconds=duration();render()},
  skip:()=>timerFinish(true),lap:()=>{laps.unshift(timeString());render()},
  adjust:(k,dir)=>{let [,,min,max]=timerOpts.find(t=>t[0]===k);state[k]=clamp(state[k]+Number(dir)*(k==='goal'?5:1),min,max);round=Math.min(round,state.sessions);if(!running)seconds=duration();change()}
})
document.addEventListener('input',e=>{
  if(e.target.id!=='minutes')return
  if(mode===1)state.focus=+e.target.value;else minute=+e.target.value
  seconds=duration();timerTick();save()
})
const surahs=('Al-Fatihah|Al-Baqarah|Ali Imran|An-Nisa|Al-Ma’idah|Al-An’am|Al-A’raf|Al-Anfal|At-Tawbah|Yunus|Hud|Yusuf|Ar-Ra’d|Ibrahim|Al-Hijr|An-Nahl|Al-Isra|Al-Kahf|Maryam|Ta-Ha|Al-Anbiya|Al-Hajj|Al-Mu’minun|An-Nur|Al-Furqan|Ash-Shu’ara|An-Naml|Al-Qasas|Al-Ankabut|Ar-Rum|Luqman|As-Sajdah|Al-Ahzab|Saba|Fatir|Ya-Sin|As-Saffat|Sad|Az-Zumar|Ghafir|Fussilat|Ash-Shura|Az-Zukhruf|Ad-Dukhan|Al-Jathiyah|Al-Ahqaf|Muhammad|Al-Fath|Al-Hujurat|Qaf|Adh-Dhariyat|At-Tur|An-Najm|Al-Qamar|Ar-Rahman|Al-Waqi’ah|Al-Hadid|Al-Mujadilah|Al-Hashr|Al-Mumtahanah|As-Saff|Al-Jumu’ah|Al-Munafiqun|At-Taghabun|At-Talaq|At-Tahrim|Al-Mulk|Al-Qalam|Al-Haqqah|Al-Ma’arij|Nuh|Al-Jinn|Al-Muzzammil|Al-Muddaththir|Al-Qiyamah|Al-Insan|Al-Mursalat|An-Naba|An-Nazi’at|Abasa|At-Takwir|Al-Infitar|Al-Mutaffifin|Al-Inshiqaq|Al-Buruj|At-Tariq|Al-A’la|Al-Ghashiyah|Al-Fajr|Al-Balad|Ash-Shams|Al-Layl|Ad-Duha|Ash-Sharh|At-Tin|Al-Alaq|Al-Qadr|Al-Bayyinah|Az-Zalzalah|Al-Adiyat|Al-Qari’ah|At-Takathur|Al-Asr|Al-Humazah|Al-Fil|Quraysh|Al-Ma’un|Al-Kawthar|Al-Kafirun|An-Nasr|Al-Masad|Al-Ikhlas|Al-Falaq|An-Nas').split('|')
const stations=[['Cairo, Egypt','cairo'],['Al-Minshawi','mohammed_siddiq_alminshawi'],['Al-Hussary','mahmoud_khalil_alhussary'],['Al-Minshawi · Mujawwad','mohammed_siddiq_alminshawi_mojawwad']]
let source=0,systemTrack=null,mediaTab=0,mediaBusy=false
const playing=i=>i===2?systemTrack?.playing:source===i&&!audio.paused
const transport=(i,mini=false)=>`<div class="row center transport ${mini?'small':''}">${[['skip-back','Previous'],[playing(i)?'pause':'play',playing(i)?'Pause':'Play'],['skip-forward','Next']].map(([ic,l],j)=>btn('transport:'+i+':'+j,l,icon(ic,j===1&&!mini?17:12,true),j===1?'play':'')).join('')}</div>`
const cover=(i,size)=>`<div class="cover cover${i}" style="width:${size}px;height:${size}px">${i===0?(size>90?'<span>Al-Quran</span>':'')+'<b>'+esc(surahs[state.surah-1])+'</b>':icon(i===1?'book-open':'square-play',size*.4,true)}</div>`
function track(i){
  if(i===2)return [systemTrack?.title||'Windows media',systemTrack?.artist||'Play a video in your browser']
  if(i===1)return ['Quran Radio',stations[state.station][0]]
  return ['Surah '+surahs[state.surah-1],'Muhammad Siddiq Al-Minshawi']
}
function playerCard(i,radio=false){
  const [title,artist]=track(i)
  return card(`${radio?'<div class="row spread">'+tag('radio','Quran radio')+'<small class="pink">● LIVE</small></div>':''}
   ${btn('mediaView:'+i,'Open player',cover(i,radio?44:66)+`<div class="col grow"><b class="cut">${esc(title)}</b><small>${esc(artist)}</small>${!radio?'<small class="green">'+(playing(i)?'Now playing':'Ready to play')+'</small>':''}</div>`,'track left row')}${transport(i,!radio)}`,radio?'station':'player')
}
function queue(i){
  const names=i===1?stations.map(s=>s[0]):surahs
  const start=i===1?state.station+1:state.surah
  return names.map((_,j)=>{
    const n=(start+j)%names.length
    return btn('load:'+i+':'+n,'Play '+names[n],`<small>${n+1}</small><span class="book">${icon(i===1?'radio':'book-open',15)}</span><b>${esc(names[n])}</b><span class="right">${icon('play',10,true)}</span>`,'queue row')
  }).join('')
}
panels.media=()=>{
  const i=mediaTab,[title,artist]=track(i)
  return `<div class="row center mediaTabs">${['Now playing','Quran radio','Windows media','YouTube'].map((t,k)=>btn(k===3?'go:video':'mediaView:'+k,t,icon(['audio-lines','radio','monitor','square-play'][k],11)+t,'chip '+(i===k?'selected':''))).join('')}</div>
  ${card(i===2?'<div class="empty">'+icon('monitor',25)+'Controls the active Windows media session.'+pill('link:youtube','Open YouTube')+'</div>':tag('list-music',i===1?'More stations':'Up next')+'<div class="scroll">'+queue(i)+'</div>','queueCard')}
  <div class="row grow" style="gap:18px"><div class="col grow" style="gap:9px"><div class="row spread"><div class="grow"><h2 class="cut" id="mediaTitle">${esc(title)}</h2><small class="cut" id="mediaArtist">${esc(artist)}</small></div>${icon(['book-open','radio','monitor'][i],15)}</div>
  <input type="range" aria-label="Seek" id="seek" min="0" max="1000" value="0" ${i===1?'disabled':''}>
  <div class="row spread"><small id="pos">00:00</small><small id="dur">${i===1?'LIVE':'–:––'}</small></div>
  <div id="controls">${transport(i)}</div><div class="row">${icon('volume-2')}<input class="grow" aria-label="${i===2?'System':'Player'} volume" id="volume" type="range" value="${Math.round(100*(i===2?systemTrack?.volume??1:state.volume))}">${icon('audio-lines')}</div></div>${cover(i,117)}</div>`
}
function mediaTick(){
  if(!open||page!=='media')return
  const sys=mediaTab===2,pos=sys?systemTrack?.pos:source===mediaTab?audio.currentTime:0,dur=sys?systemTrack?.duration:source===mediaTab?audio.duration:0
  $('#pos').textContent=pretty(pos)
  if(mediaTab!==1)$('#dur').textContent=dur&&isFinite(dur)?'−'+pretty(dur-pos):'–:––'
  if(!$('#seek').matches(':active'))$('#seek').value=dur?pos/dur*1000:0
}
async function updateMedia(cmd='info',value){
  if(mediaBusy&&cmd==='info')return
  mediaBusy=true
  const old=systemTrack
  systemTrack=await call('media',cmd,value)
  mediaBusy=false
  if(open&&mediaTab===2&&page==='media'&&(old?.title!==systemTrack?.title||old?.playing!==systemTrack?.playing))render()
  if(!systemTrack&&cmd!=='info')toast('Start playback in YouTube or another media app first.')
}
let request=0
async function playStream(i){
  const token=++request
  const path=i===1&&state.station===0?await call('cairo'):i===1?'https://backup.qurango.net/radio/'+stations[state.station][1]:'https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/'+String(state.surah).padStart(3,'0')+'.mp3'
  if(!path||token!==request)return
  if(audio.src!==path||audio.error)audio.src=path
  source=i;audio.volume=state.volume
  audio.play().catch(e=>{if(e.name!=='AbortError')toast('Stream unavailable. Check your connection or try another station.')})
}
Object.assign(actions,{
  mediaView:i=>{mediaTab=+i;go('media')},
  load:(i,n)=>{if(+i===1)state.station=+n;else state.surah=+n+1;playStream(+i);change()},
  transport:(i,j)=>{
    i=+i;j=+j
    if(i===2)return updateMedia(['prev','play','next'][j])
    if(j===1){if(playing(i))audio.pause();else playStream(i)}
    else {const n=i===1?stations.length:surahs.length;actions.load(i,((i===1?state.station:state.surah-1)+j-1+n)%n)}
  }
})
audio.onended=()=>actions.transport(source,2)
audio.onplay=audio.onplaying=audio.onpause=()=>{if(open&&['media','widgets','home'].includes(page)&&!document.activeElement.matches('input'))render()}
document.addEventListener('input',e=>{
  if(e.target.id==='volume'){
    if(mediaTab===2)call('volume',e.target.value)
    else{audio.volume=state.volume=+e.target.value/100;save()}
  }
  if(e.target.id==='seek'){
    const pct=e.target.value/1000
    if(mediaTab===2&&systemTrack)updateMedia('seek',Math.floor(pct*systemTrack.duration))
    else if(source===mediaTab&&isFinite(audio.duration))audio.currentTime=audio.duration*pct
  }
})


let awake=0,awakeUntil=0,startup=false,systemDark=false,micMuted=false
const phrases=["سُبْحَانَ اللَّهِ","الْحَمْدُ لِلَّهِ","اللَّهُ أَكْبَرُ","لَا إِلَٰهَ إِلَّا اللَّهُ","أَسْتَغْفِرُ اللَّهَ","سُبْحَانَ اللَّهِ وَبِحَمْدِهِ","سُبْحَانَ اللَّهِ الْعَظِيمِ","سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ","لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ","اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَىٰ نَبِيِّنَا مُحَمَّدٍ"]
const normalizeDhikr=()=>{state.dhikr=phrases.map((_,i)=>Number.isFinite(state.dhikr?.[i])?state.dhikr[i]:0);state.phrase=Number.isInteger(state.phrase)&&state.phrase>=0&&state.phrase<phrases.length?state.phrase:0}
normalizeDhikr()
function clockCard(){
  return card(`<div class="row"><b id="time"></b><small id="ampm"></small></div><small>${fmt(now(),{weekday:'long',day:'numeric',month:'short'})}</small><div class="grow"></div><b class="green">${fmt(now(),{calendar:'islamic-umalqura',day:'numeric',month:'short',year:'numeric'})}</b>`,'clock')
}
panels.home=()=>`<div class="strip">${playerCard(source)}${clockCard()}${prayerCard()}${homeTasks()}${habitCard()}${screenCard()}</div>`
const quick=[['awake','Keep awake','moon-star'],['focus','Focus','timer'],['theme','Dark / light','contrast'],['mic','Microphone','mic'],['color','Color picker','pipette'],['ocr','Grab text','scan-text'],['desktop','Desktop','monitor-down'],['snip','Screenshot','camera'],['record','Record','circle-dot'],['lock','Lock','lock-keyhole']]
function widgetsCalendar(){
  const events=sortedEvents().filter(e=>dateDiff(e.date)>=0)
  return card(tag('calendar-days','Calendar')+`<div class="row grow">${calendar(true)}<div class="col grow">${events.slice(0,3).map(e=>btn('date:'+e.date,e.name,`<div style="border-left:2px solid ${colors[e.i%6]};padding-left:6px" class="grow"><b class="cut">${esc(e.name)}</b><small>${fmt(toDate(e.date),{weekday:'short',month:'short',day:'numeric'})}</small></div>`,'left row')).join('')||pill('go:events','Add event')}</div></div>`,'calWidget')
}
panels.widgets=()=>card(`<div class="row spread">${tag('circle',"الأذكار")}<small>${state.phrase+1}/${phrases.length}</small></div>
${btn('count',"تسبيح",ring(percent(state.dhikr[state.phrase],33),colors[2],56,state.dhikr[state.phrase]),'count')}
<b lang="ar" dir="rtl" class="dhikr-phrase ${phrases[state.phrase].length>36?'long':''}">${phrases[state.phrase]}</b><div class="row center">${pill('repeat',"تصفير")}${pill('nextPhrase',"التالي")}</div>`,'dhikr')+
widgetsCalendar()+card(`${tag('coffee','Keep awake')}${ib('quick:awake',awake?'Allow sleep':'Prevent sleep','moon-star','soft awake '+(awake?'primary':''),19)}
<small id="awakeStatus"></small><div class="row center">${[30,60,120].map((v,i)=>pill('awake:'+v,['30m','1h','2h'][i],awake===v)).join('')}</div>`,'awakeCard')+
card(tag('zap','Quick actions')+'<div class="actions grow">'+quick.map(([k,l,i])=>btn('quick:'+k,l,'<span class="soft">'+icon(i,13)+'</span>'+l,(k==='awake'&&awake)||(k==='theme'&&systemDark)||(k==='mic'&&micMuted)?'green':'')).join('')+'</div>','quick')+playerCard(1,true)
Object.assign(actions,{
  count:()=>{if(state.dhikr[state.phrase]===33)return actions.nextPhrase();state.dhikr[state.phrase]++;change()},
  nextPhrase:()=>{state.phrase=(state.phrase+1)%phrases.length;change()},repeat:()=>{state.dhikr=phrases.map(()=>0);state.phrase=0;change()},
  awake:async m=>{awake=await call('awake',Number(m));awakeUntil=now()+60000*awake;render()},
  quick:async k=>{
    if(k==='awake')return actions.awake(awake?0:-1)
    if(k==='color'){
      busy++
      try{const {sRGBHex}=await new EyeDropper().open();await call('copy',sRGBHex);toast(sRGBHex+' copied')}
      catch(e){if(e.name!=='AbortError')toast('EyeDropper is unavailable.')}finally{busy--;leave()}
      return
    }
    if(['snip','record','desktop','ocr'].includes(k))close()
    const v=await modal('quick',k)
    if(k==='ocr'&&v){await call('copy',v);go('widgets');toast('Recognized text copied')}
    if(k==='mic'&&v!==undefined){micMuted=v;render();toast(v?'Microphone muted':'Microphone on')}
    if(k==='theme'&&v!==undefined){systemDark=!v;render();toast(v?'Windows light mode':'Windows dark mode')}
  }
})
function option(key,label,value=state[key]){
  return `<label class="row spread">${label}<input type="checkbox" data-opt="${key}" ${value?'checked':''}></label>`
}
function number(key,label,min,max,step=1){
  return `<label class="row spread">${label}<input type="number" min="${min}" max="${max}" step="${step}" data-opt="${key}" value="${state[key]}"></label>`
}
const methods={Egyptian:'Egyptian',MuslimWorldLeague:'Muslim World League',NorthAmerica:'North America',Karachi:'Karachi',UmmAlQura:'Umm al-Qura',Dubai:'Dubai',Qatar:'Qatar',Kuwait:'Kuwait',Singapore:'Singapore'}
panels.settings=()=>card(`<h3>Notch</h3>${option('hover','Expand on hover')}${option('translucentHome','Translucent Home')}${option('reduce','Reduce motion')}${option('startup','Start with Windows',startup)}${number('delay','Close delay (ms)',150,5000,50)}
<label class="row spread">Size<select data-opt="scale">${[.8,.9,1,1.05,1.1].map(n=>`<option value="${n}" ${state.scale===n?'selected':''}>${Math.round(n*100)}%</option>`).join('')}</select></label><small>Ctrl + Alt + N toggles the notch. Press Esc to collapse. Use Ctrl + Tab to switch panels.</small>`)+
card(`<h3>Prayer times</h3><small>Default · Cairo, Egypt. Set coordinates for your location. Times use the Windows time zone.</small>
${number('lat','Latitude',-89,89,'any')}${number('lon','Longitude',-180,180,'any')}
<label class="row spread">Method<select data-opt="method">${Object.entries(methods).map(([k,l])=>`<option value="${k}" ${state.method===k?'selected':''}>${l}</option>`).join('')}</select></label>
${option('hanafi','Hanafi Asr')}${option('alert','Prayer reminders')}
<div class="row spread"><label class="row">${prayerSound?'Call':'Adhan'} volume <input type="range" data-opt="adhanVolume" min="0" max="1" step=".01" value="${state.adhanVolume}"></label>${pill('previewCall','Preview call')}</div>`,'prayerOptions')+
card(`<h3>Data & privacy</h3>${option('history','Clipboard history')}<small>Copied text, including sensitive items, stays in memory for this session.</small>${option('activity','Local AI activity')}<small>Read Codex and Claude Code logs locally for model counts and activity.</small>
${pill('clearExamples','Remove example tasks and events')}<div class="row spread">${pill('go:home','Back to Home')}${pill('quit','Quit Notch')}</div>`)
actions.clearExamples=()=>{state.tasks=state.tasks.filter(t=>!t.example);state.events=state.events.filter(e=>!e.example);detail=-1;filter='';change();toast('Examples removed')}
document.addEventListener('change',async e=>{
  const input=e.target,k=input.dataset.opt
  if(!k)return
  if(!input.checkValidity()||!input.value){input.value=state[k];return}
  if(k==='startup'){startup=await call('startup',input.checked);input.checked=startup;return}
  state[k]=input.type==='checkbox'?input.checked:k==='method'?input.value:+input.value
  if(k==='history'){clips=[];call('monitor',state.history)}
  if(k==='activity'&&!state.activity)activity={items:[],counts:{}}
  if(['lat','lon','method','hanafi'].includes(k)){prayerKey='';updatePrayer()}
  save();shape()
})
function compact(){
  const next=nextPrayer
  let long=!prayerCall&&!running&&Math.floor(now()/6000)%3===2&&!!next
  if(!!extra!==long){extra=long?1:0;shape()}
  let label=next?next.name+' · '+hm(next.at):hm(new Date())
  if(running)label=timeString()
  if(prayerCall)label=prayerNames[prayerCall.i]+' · '+callTime()
  if(long)label=next.name+' in '+remaining(next.at)
  const content=`<span class="row ${long?'':'green'}">${icon(running?'timer':'moon-star',12)}${long?label:''}</span>${long?icon('sparkles',12):'<b>'+label+'</b>'}`
  if($('#mini').dataset.label!==label){
    $('#mini').dataset.label=label;$('#mini').innerHTML=content
    if(!state.reduce)$('#mini').animate([{opacity:.1,transform:'translateY(-3px)'},{opacity:1,transform:'none'}],{duration:280})
  }
}
function remaining(date){let m=Math.max(0,Math.ceil((date-now())/60000));return (m>=60?Math.floor(m/60)+'h ':'')+m%60+'m'}
function tick(){
  timerTick()
  if(!open)return compact()
  if(page==='home'){
    const d=new Date()
    $('#time').textContent=hm(d)
    $('#ampm').textContent=d.getHours()<12?'AM':'PM'
    $('#next').textContent=nextPrayer?nextPrayer.name+' in '+remaining(nextPrayer.at):'Prayer settings'
  }
  if(page==='widgets')$('#awakeStatus').textContent=awake?(awake>0?'Awake for '+remaining(awakeUntil):'Sleep prevented'):'Normal sleep settings'
  mediaTick()
}
async function power(){
  const p=await call('power')
  if(p)$('#battery').innerHTML=icon(p.plugged?'battery-charging':'battery',14)+(p.level<=100?p.level+'%':'AC')
}
async function refresh(){
  if(page==='system')systemUpdate()
  if(page==='media'&&mediaTab===2)updateMedia()
  if(page==='ai')updateAI()
  if(page==='downloads'){recent=await call('downloads')||[];if(open&&page==='downloads')render()}
}
async function init(){
  restorePrayerCall()
  updatePrayer();shape();compact();power()
  if(state.history)call('monitor',true)
  if(state.files.length)call('register',state.files)
  startup=await call('startup')
  setInterval(()=>{updatePrayer();callTick();tick()},500)
  setInterval(power,30000)
  setInterval(()=>{if(open&&['home','system','media','ai'].includes(page))refresh()},2400)
  setInterval(()=>{if(open&&page==='downloads')refresh()},15000)
}
init()

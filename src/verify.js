const fs=require('fs')
const wait=n=>new Promise(r=>setTimeout(r,n))
module.exports=async (win,api,dialog)=>{
  const assert=require('assert/strict'),path=require('path'),os=require('os')
  const temp=fs.mkdtempSync(path.join(process.cwd(),'fixture-'))
  const fixture=path.join(temp,'original.png')
  const updates=require('./updates')
  const tag='v1.10.0',name='My-Notch-Setup.exe'
  const asset={name,state:'uploaded',size:3,digest:'sha256:'+'0'.repeat(64),
    browser_download_url:'https://github.com/Yaseen301/My-Notch/releases/download/'+tag+'/'+name}
  const release={tag_name:tag,assets:[asset]}
  assert.equal(updates.release(release,'1.9.9').tag,tag)
  for(const version of ['1.10.0','2.0.0'])assert.equal(updates.release(release,version),undefined)
  for(const flags of [{draft:true},{prerelease:true},{tag_name:'v1.11.0-beta'}])
    assert.equal(updates.release({...release,...flags},'1.0.0'),undefined)
  for(const fields of [{digest:null},{browser_download_url:'https://example.com/a.exe'},{size:0}])
    assert.throws(()=>updates.release({...release,assets:[{...asset,...fields}]},'1.0.0'))
  const realFetch=global.fetch
  try{
    global.fetch=async()=>new Response('bad',{headers:{'content-length':'3'}})
    await assert.rejects(updates.download(updates.release(release,'1.0.0'),path.join(temp,'bad.bin')),/checksum/)
  }finally{global.fetch=realFetch}
  console.log('Update version, origin, channel and checksum checks passed')
  const png=require('electron').nativeImage.createFromBitmap(Buffer.from([30,60,100,255]),{width:1,height:1}).toPNG()
  fs.writeFileSync(fixture,png)
  const realSave=dialog.showSaveDialog,realMessage=dialog.showMessageBox
  try{
    for(const [response,ext] of [[1,'jpg'],[2,'zip']]){
      const output=path.join(temp,'copy.'+ext)
      dialog.showMessageBox=async()=>({response})
      dialog.showSaveDialog=async()=>({filePath:output})
      assert.equal(await api.convert(api.register([fixture])),output)
      assert.equal(fs.readFileSync(output).readUInt16BE(),response===1?0xffd8:0x504b)
      assert.deepEqual(fs.readFileSync(fixture),png)
    }
    console.log('JPEG and ZIP conversions passed')
  }finally{dialog.showSaveDialog=realSave;dialog.showMessageBox=realMessage}
  const js=s=>win.webContents.executeJavaScript(s)
  const original=await js('localStorage.notch')
  const reload=()=>new Promise(resolve=>{
    win.webContents.once('did-finish-load',resolve)
    win.webContents.reload()
  })
  try{
    const {PassThrough}=require('node:stream')
    const readers=[],received=[]
    const monitor=require('./clipboard')
    const stop=monitor(text=>received.push(text),()=>{
      const proc=new (require('node:events').EventEmitter)()
      proc.stdin=new PassThrough()
      proc.stdout=new PassThrough()
      proc.kill=()=>{proc.stopped=true}
      readers.push(proc)
      return proc
    },20)
    for(let i=0;i<40&&readers.length<2;i++)await wait(10)
    assert.equal(readers[0].stopped,true)
    const reply=(reader,s)=>reader.stdout.write(JSON.stringify(s)+'\n')
    reply(readers[0],'stale')
    for(const s of [null,'   ','a'.repeat(32001),'عربي\nTest'])reply(readers[1],s)
    stop()
    reply(readers[1],'too late')
    assert.deepEqual(received,['عربي\nTest'])
    assert.equal(readers[1].stopped,true)
    await js(`go('settings');const historyToggle=()=>{go('settings');$('[data-opt="history"]').click()}
      if(state.history)historyToggle()
      historyToggle();go('clips')`)
    await wait(800)
    assert.deepEqual(await js(`[state.history,page,JSON.parse(localStorage.notch).history]`),[true,'clips',true])
    await js("historyToggle();go('clips');$('[data-a=enableClips]').click()")
    await reload()
    assert.equal(await js('state.history'),true)
    await js(`go('home');for(let i=0;i<34;i++)addClip(String(i).padEnd(32000,'x'))
      addClip(clips[0]);go('clips')`)
    assert.deepEqual(await js("[clips.length,clips[0].length,$('.clip span').textContent.length]"),[32,32000,256])
    await js(`go('settings');for(let i=0;i<5;i++)$('[data-opt="history"]').click();go('home')`)
    assert.deepEqual(await js('[state.history,clips.length,page]'),[false,0,'home'])
    console.log('Clipboard timeout, stale reads, toggles, startup, long text and navigation passed')
    await js(`close();stopCall();state.measure=false;state.checks={};state.alert=true;go('settings')
      const realNow=Date.now
      const vol=$('[data-opt="adhanVolume"]');vol.value=.32;vol.dispatchEvent(new Event('change',{bubbles:true}))
      $('[data-a="previewCall"]').click()`)
    await wait(950)
    const capture=async name=>fs.writeFileSync(name+'.png',(await win.webContents.capturePage()).toPNG())
    await capture('call')
    const custom=fs.existsSync(path.join(require('electron').app.getPath('userData'),'PrayerCall.mp3'))
    if(!custom)assert.ok(await js("callAudio.currentSrc.endsWith('/prayer-call.mp3')&&Math.abs(callAudio.duration-21.6555)<.1"))
    assert.deepEqual(await js(`[page,callAudio.volume,callAudio.currentTime>0,!callAudio.paused,callAudio.duration>0,callAudio.currentSrc.endsWith('/PrayerCall.mp3')]`),['prayerCall',.32,true,true,true,custom])
    console.log('Prayer sound',custom?'personal':'bundled',await js('callAudio.duration'),'seconds')
    await js("$('.answer').click()")
    await wait(520)
    await capture('countdown')
    assert.deepEqual(await js("[callAudio.paused,prayerCall.phase,callTime()]"),[true,'timer','05:00'])
    await js("$('[data-a=skipCall]').click()")
    await wait(520)
    await capture('confirm')
    await js("$('.answer').click()")
    assert.deepEqual(await js('state.checks'),{})
    for(const i of [0,1,2,3,4,5]){
      await js(`localStorage.removeItem('prayerCall${i}');Date.now=()=>+schedule[${i}].at;prayerKey='';updatePrayer()`)
      assert.equal(await js("prayerCall?.i??null"),i===1?null:i)
      if(i===1)continue
      assert.deepEqual(await js("[callAudio.currentSrc.endsWith('/PrayerCall.mp3'),callAudio.paused]"),[custom,false])
      if(i===5)break
      await js("$('.later').click();prayerKey='';updatePrayer()")
      assert.deepEqual(await js("[open,callAudio.paused,checks()]"),[false,true,[]])
    }
    await js('const acceptedAt=realNow();Date.now=()=>acceptedAt;true')
    assert.equal(await js("$('.answer').click();prayerCall.until-now()"),300000)
    await reload()
    const resume=async()=>{win.webContents.send('event','resume');await wait(100)}
    await js(`checkPrayerCall([{i:5,at:new Date()}])`)
    await resume()
    assert.deepEqual(await js('[prayerCall.phase,callAudio.paused,checks()]'),['timer',true,[]])
    await js("close();const endCall=prayerCall.until;Date.now=()=>endCall;true")
    await resume()
    assert.deepEqual(await js('[open,prayerCall.phase,checks()]'),[true,'confirm',[]])
    await js("$('.answer').click();actions.confirmCall()")
    assert.deepEqual(await js('JSON.parse(localStorage.notch).checks[day()]'),['p5'])
    assert.equal(await js('summary(historyDays(day(),day(1)),0).done'),1)
    await js(`ringPrayer(5,day(-1),false);actions.acceptCall();prayerCall.until=now();callTick();actions.confirmCall()`)
    assert.deepEqual(await js('[state.checks[day(-1)],checks()]'),[['p5'],['p5']])
    console.log('Prayer Call playback, preview, five prayers, dismissal, restart, resume, countdown and history passed')
    const legacy={measure:false,checks:{'2023-12-31':['p0','p2','m0']},habitDays:{'2023-12-31':[8,0,1]},
      tasks:[{title:'Legacy',date:'2023-12-31',status:2}],screenDays:{'2024-01-01':{Editor:90}},notes:['Keep']}
    await js(`localStorage.notch=${JSON.stringify(JSON.stringify(legacy))}`)
    await reload()
    await js(`go('manage');const form=$('#newHabit');form.elements.label.value='Walk';form.requestSubmit()
      actions.move(3,-1);const input=$('[data-rename="0"]');input.value='Hydrate';input.dispatchEvent(new Event('change',{bubbles:true}))
      go('home');actions.habit(3);actions.archive(3)
      go('tasks');draftTitle='Finish';actions.addTask();actions.done(0);actions.done(0);actions.done(0);actions.deleteTask(0)
      account('Editor',90);true`)
    await reload()
    assert.deepEqual(await js(`[state.notes[0],state.habits[0].label,state.habits[2].archived,counts(day())[3],
      ...counts('2023-12-31'),Object.keys(state.finished).length,totalFor(day())]`),['Keep','Hydrate',true,1,8,0,1,2,90])
    assert.deepEqual(await js(`[periodStart('2023-12-31',1,1),periodStart('2024-02-29',2,1),periodStart('2024-02-29',3,1),
      ...metrics.map((_,i)=>summary(historyDays('2023-01-01','2024-01-01'),i).done),
      historyDays('2023-11-01','2023-12-01').length]`),['2024-01-01','2024-03-01','2025-01-01',2,2,1,0,0])
    await js("cursor='2023-12-31';period=3;metric=1;go('progress')")
    await wait(650)
    fs.writeFileSync('year.png',(await win.webContents.capturePage()).toPNG())
    console.log('Habit edits, legacy data, reload, history and calendar rollover passed')
    const archive=path.join(temp,'transfer.notch')
    const source=await js('localStorage.notch')
    let startup=true,confirm=false,message=''
    const transfer=require('./backup')(win,{
      showSaveDialog:async()=>({filePath:archive}),
      showOpenDialog:async()=>({filePaths:[archive]}),
      showMessageBox:async(_,opts)=>{message=opts.message;return {response:confirm?1:0}}
    },{getPath:()=>temp},on=>{if(on!==undefined)startup=on;return startup})
    await transfer('save')
    assert.equal(message,'Backup saved')
    await js("state.notes=['Other computer'];state.tasks=[];state.habitDays={};save()")
    const target=await js('localStorage.notch')
    startup=false
    await transfer('restore')
    assert.equal(await js('localStorage.notch'),target)
    const good=fs.readFileSync(archive,'utf8')
    fs.writeFileSync(archive,good.replace('Hydrate','Damaged'))
    confirm=true
    await transfer('restore')
    assert.equal(message,'Cannot restore this backup')
    assert.equal(await js('localStorage.notch'),target)
    fs.writeFileSync(archive,good)
    const loaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve))
    await transfer('restore')
    assert.equal(message,'Backup restored')
    await loaded
    assert.equal(await js('localStorage.notch'),source)
    assert.equal(startup,true)
    const dir=path.join(temp,'Backups')
    const recovery=JSON.parse(fs.readFileSync(path.join(dir,fs.readdirSync(dir)[0]),'utf8'))
    assert.deepEqual(recovery.state,JSON.parse(target))
    assert.equal(recovery.startup,false)
    assert.equal(await transfer('update'),true)
    const beforeUpdate=fs.readdirSync(dir).find(name=>name.startsWith('Before update '))
    const savedUpdate=JSON.parse(fs.readFileSync(path.join(dir,beforeUpdate),'utf8'))
    assert.deepEqual(savedUpdate.state,JSON.parse(source))
    assert.equal(savedUpdate.startup,true)
    console.log('Pre-update recovery snapshot passed')
    console.log('Backup, cancellation, damaged input, recovery and full restore passed')
  }finally{
    await js(`localStorage.notch=${JSON.stringify(original)}`)
    await reload()
  }
  await js('state.measure=false;state.screenDays={}')
  await wait(400)
  console.log(await js('JSON.stringify([surahs.length,schedule.length,document.body.clientWidth,scale])'))
  const pages=await js("tabs.map(t=>t[0]).concat('screen','settings','manage','progress','drop','mini')")
  for(const page of pages){
    await js(page==='mini'?'close()':`go('${page}')`)
    await wait(page==='home'?1900:page==='system'?1500:750)
    const stats=await js(`JSON.stringify([page,open,...$$('.card,.row,.actions,.cal,.col,.clipgrid').filter(el=>!el.matches('.scroll,.strip')&&(el.scrollHeight>el.clientHeight+3||el.scrollWidth>el.clientWidth+3)&&el.clientWidth>0).map(el=>[el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])])`)
    console.log(stats)
    assert.equal(JSON.parse(stats).length,2,'Overflow on '+page)
    if(page==='home'){await js("$('.home .strip').scrollLeft=640");await wait(500)}
    assert.deepEqual(await js("Array.from(new Set($$('[data-a]').map(el=>el.dataset.a.split(':')[0]).filter(key=>typeof actions[key]!=='function')))"),[])
    const img=await win.webContents.capturePage()
    if(page!=='downloads')fs.writeFileSync(page+'.png',img.toPNG())
  }
  const tests=await js(`(async()=>{
    const check=(b,l)=>{if(!b)throw Error(l)}
    const backup=localStorage.getItem('notch')
    try{
      state.measure=false
      go('home');actions.habit(0);check(counts(day())[0]===1,'water');actions.undoHabit(0)
      state.screenDays={};account('Editor',90);check(totalFor(day())===90,'daily time')
      go('screen');actions.week(-1);check(weekOffset===-1,'weekly navigation');actions.week(1)
      check(videoURL('https://youtu.be/abcdefghijk?t=5').endsWith('watch?v=abcdefghijk'),'video link')
      check(videoURL('a b').endsWith('search_query=a%20b'),'search')
      check(surahs.length===114&&surahs[104]==='Al-Fil'&&surahs[113]==='An-Nas','Quran order')
      check(schedule.length===6&&schedule[1].at>schedule[0].at,'prayer order')
      go('home');$('[data-a="go:tasks"]').click();check(page==='tasks','navigation')
      go('tasks');draftTitle='Test <safe> #work';actions.addTask();check(state.tasks[0].project==='work'&&!$('safe'),'new task')
      actions.done(0);check(state.tasks[0].status===2,'complete task')
      actions.task(0);actions.status(1);actions.view(2);actions.deleteTask(0)
      go('events');eventName='Test';actions.addEvent();check(state.events.at(-1).name==='Test','event')
      go('timer');actions.mode(1);actions.reset();actions.run();mark-=5000;check(Math.round(timeLeft())===state.focus*60-5,'elapsed time');actions.skip();check(phase==='Short break'&&seconds===300,'Pomodoro')
      actions.mode(2);actions.run();actions.lap();check(laps.length===1,'lap');actions.mode(0);check(seconds===600,'countdown')
      go('notes');actions.newNote();$('#note').value='A new note';$('#note').dispatchEvent(new Event('input',{bubbles:true}));check(JSON.parse(localStorage.notch).notes[0]==='A new note','note')
      go('widgets');actions.count();check(state.dhikr[0]===1,'dhikr')
      go('files');stash(['C:/example.png']);check($('.file b').textContent==='example.png','file');actions.remove(0)
      check($$('[data-a]').every(el=>actions[el.dataset.a.split(':')[0]]),'missing action')
      check(usage.ram>0,'system data')
      return 'Checks passed'
    }finally{localStorage.setItem('notch',backup)}
  })()`)
  console.log(tests)
  if(process.argv.includes('--video-test')){
    await js("go('video')")
    await wait(700)
    await js("showVideo(videoURL('https://youtu.be/jNQXAC9IVRw'))")
    await wait(10500)
    const view=win.contentView.children[0]
    console.log('YouTube',view.webContents.getURL(),view.webContents.getTitle(),view.getBounds())
    fs.writeFileSync('youtube.png',(await view.webContents.capturePage()).toPNG())
    await js("actions.resizeVideo('1')")
    await wait(650)
    assert.ok(view.getBounds().width>410)
    await js("close()")
    await wait(250)
    assert.equal(win.contentView.children.length,0)
  }
  if(!process.argv.includes('--streams'))return
  console.log(await js(`(async()=>{
    const result=[]
    audio.muted=true
    for(const [tab,index] of [[1,0],[1,1],[0,2]]){
      if(tab===1)state.station=index
      await playStream(tab)
      for(let i=0;i<45&&!audio.error&&audio.readyState<2;i++)await new Promise(r=>setTimeout(r,180))
      result.push([tab,index,audio.readyState,audio.error?.message])
      audio.pause();audio.removeAttribute('src');audio.load()
    }
    return JSON.stringify(result)
  })()`))
}

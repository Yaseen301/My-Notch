const fs=require('fs')
const wait=n=>new Promise(r=>setTimeout(r,n))
module.exports=async (win,api,dialog)=>{
  const assert=require('assert/strict'),path=require('path'),os=require('os')
  const temp=fs.mkdtempSync(path.join(process.cwd(),'fixture-'))
  const fixture=path.join(temp,'original.png')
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
  await js('state.measure=false;state.screenDays={}')
  await wait(400)
  console.log(await js('JSON.stringify([surahs.length,schedule.length,document.body.clientWidth,scale])'))
  const pages=await js("tabs.map(t=>t[0]).concat('screen','settings','drop','mini')")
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

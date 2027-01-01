const {app,BrowserWindow,Tray,Menu,ipcMain,screen,globalShortcut,shell,dialog,clipboard,powerSaveBlocker,nativeImage,Notification}=require('electron')
const path=require('path'),fs=require('fs'),os=require('os'),f=fs.promises
const {spawn}=require('child_process')
const testing=process.argv.includes('--verify')
if(testing)app.setPath('userData',path.join(process.cwd(),'test-profile'))
if(!app.requestSingleInstanceLock())app.quit()
let win,tray,worker,serial=0,blocker,wakeTimer,watch,prevStats,interactive=null,region=[230,27,false]
const pending=new Map(),known=new Set()
const send=(...data)=>{if(win&&!win.isDestroyed())win.webContents.send('event',...data)}
function native(...args){
  if(!worker){
    worker=spawn(path.join(__dirname,'Windows.exe'),[],{windowsHide:true,stdio:['pipe','pipe','ignore']})
    require('readline').createInterface({input:worker.stdout}).on('line',line=>{
      const {id,result,error}=JSON.parse(line),p=pending.get(id)
      if(p){pending.delete(id);error?p.reject(new Error(error)):p.resolve(result)}
    })
    worker.on('exit',()=>{worker=null;for(const p of pending.values())p.reject(Error('Windows service stopped'));pending.clear()})
  }
  return new Promise((resolve,reject)=>{
    const id=String(++serial)
    pending.set(id,{resolve,reject})
    worker.stdin.write(JSON.stringify([id,...args.map(String)])+'\n')
  })
}
function position(){
  const {x,y,width}=screen.getPrimaryDisplay().bounds
  const w=Math.min(width,1420)
  win.setBounds({x:x+Math.floor((width-w)/2),y,width:w,height:460})
}
// Keep the transparent margins and the space on either side of the dock usable.
function pointer(){
  if(win.isDestroyed()||!win.isVisible())return
  const p=screen.getCursorScreenPoint(),b=win.getBounds(),[w,h,open]=region
  const x=Math.abs(p.x-b.x-b.width/2),y=p.y-b.y
  const hit=y>=0&&((x<w/2+4&&y<h+3)||(open&&y<h+48&&x<228))
  if(interactive!==hit){
    interactive=hit
    win.setIgnoreMouseEvents(!hit)
    send('hover',hit)
  }
}
function show(view='home'){win.showInactive();send('show',view)}
function icon(){
  let pixels=Buffer.alloc(32*32*4)
  for(let y=3;y<29;y++)for(let x=1;x<31;x++){
    const dx=Math.max(0,Math.abs(x-15.5)-8),dy=Math.max(0,Math.abs(y-15.5)-6)
    if(dx*dx+dy*dy<44){
      const bright=y>10&&y<21&&x>6&&x<25
      pixels.writeUInt32LE(bright?0xff47ee89:0xff111111,(y*32+x)*4)
    }
  }
  return nativeImage.createFromBitmap(pixels,{width:32,height:32})
}
function awake(minutes){
  if(blocker!==undefined)powerSaveBlocker.stop(blocker)
  clearTimeout(wakeTimer);blocker=undefined
  if(minutes){
    blocker=powerSaveBlocker.start('prevent-display-sleep')
    if(minutes>0)wakeTimer=setTimeout(()=>{awake(0);send('awake',0)},minutes*60000)
  }
  return minutes
}
async function stats(){
  const totals=os.cpus().reduce((v,c)=>[v[0]+c.times.idle,v[1]+Object.values(c.times).reduce((x,y)=>x+y)],[0,0])
  const device=await native('stats'),disk=await f.statfs(path.parse(os.homedir()).root),now=Date.now()
  const old=prevStats||{totals,device,now:now-1000},secs=Math.max(.01,(now-old.now)/1000)
  const cpu=100*(1-(totals[0]-old.totals[0])/Math.max(1,totals[1]-old.totals[1]))
  const rate=k=>Math.max(0,(device[k]-old.device[k])/1024/secs)
  const gb=n=>+(n/1073741824).toFixed(1)
  const data={cpu:prevStats?Math.round(cpu):null,ram:gb(os.totalmem()-os.freemem()),total:gb(os.totalmem()),free:gb(disk.bavail*disk.bsize),size:gb(disk.blocks*disk.bsize),...device,down:rate('rx'),up:rate('tx')}
  prevStats={totals,device,now}
  return data
}
async function downloads(){
  const dir=app.getPath('downloads')
  const entries=await f.readdir(dir,{withFileTypes:true})
  const items=await Promise.all(entries.filter(e=>e.isFile()&&!/(\.ini|\.tmp|\.part|\.crdownload|\.download)$/i.test(e.name)).map(async e=>{
    const file=path.join(dir,e.name)
    try{return {file,time:(await f.stat(file)).mtimeMs}}catch{return null}
  }))
  const newest=items.filter(Boolean).sort((a,b)=>b.time-a.time).slice(0,30)
  newest.forEach(i=>known.add(i.file));return newest
}
function check(files){
  if(!Array.isArray(files)||!files.length||files.some(p=>!known.has(p)||!fs.existsSync(p)))throw Error('Select an available file first.')
  return files
}
async function convert(files){
  const src=check(files)[0],ext=path.extname(src)
  const formats=files.length===1&&/^\.(jpg|jpeg|png|webp|bmp|gif|ico)$/i.test(ext)?['PNG','JPG','ZIP']:['ZIP']
  const {response}=await dialog.showMessageBox(win,{message:'Save a converted copy',detail:'Choose a format. ZIP can package any file.',buttons:[...formats,'Cancel'],cancelId:formats.length})
  const format=formats[response]?.toLowerCase()
  if(!format)return
  let {filePath}=await dialog.showSaveDialog(win,{defaultPath:path.join(path.dirname(src),path.basename(src,ext)+' copy.'+format),filters:[{name:format.toUpperCase(),extensions:[format]}]})
  if(!filePath)return
  if(fs.existsSync(filePath))throw Error('Choose a new file name to keep the original.')
  if(format==='zip')await native('zip',filePath,...files)
  else{
    const img=nativeImage.createFromPath(src)
    if(img.isEmpty())throw Error('This image cannot be converted.')
    await f.writeFile(filePath,format==='png'?img.toPNG():img.toJPEG(94),{flag:'wx'})
  }
  known.add(filePath);return filePath
}
function monitor(on){
  watch?.()
  watch=on?require('./clipboard')(s=>send('clip',s)):null
}
let video
function youtube(destination,bounds){
  if(!bounds){
    if(video){win.contentView.removeChildView(video);video.webContents.close();video=null}
    return
  }
  if(!video){
    video=new (require('electron').WebContentsView)({webPreferences:{partition:'notch-video',sandbox:true,contextIsolation:true,nodeIntegration:false}})
    const wc=video.webContents
    wc.session.setPermissionRequestHandler((_,permission,cb)=>cb(false))
    wc.session.on('will-download',event=>event.preventDefault())
    wc.setWindowOpenHandler(()=>({action:'deny'}))
    wc.on('will-navigate',(e,url)=>{if(!/^https:\/\/(www\.|m\.|consent\.)?youtube\.com\//.test(url))e.preventDefault()})
    wc.on('before-input-event',(_,input)=>{if(input.key==='Escape'&&input.type==='keyDown')send('toggle')})
    const zoom=()=>wc.setZoomFactor(Math.max(.4,Math.min(.8,video.getBounds().width/800)))
    wc.on('dom-ready',()=>{if(video?.webContents===wc)zoom()})
    if(testing)wc.setAudioMuted(true)
    win.contentView.addChildView(video)
  }
  video.setBounds(bounds)
  video.webContents.setZoomFactor(Math.max(.4,Math.min(.8,bounds.width/800)))
  const wc=video.webContents
  if(destination==='back'){if(wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();return}
  if(destination){
    const url=new URL(destination)
    if(url.origin!=='https://www.youtube.com')throw Error('Use a YouTube URL.')
    wc.loadURL(url.href).catch(e=>{if(e.code!=='ERR_ABORTED')send('videoError')})
  }
}
const api={
  youtube,
  prayerCall:()=>{if(!testing&&!win.isVisible())win.showInactive()},
  foreground:()=>require('electron').powerMonitor.getSystemIdleTime()<120?native('foreground'):null,
  cairo:async()=>{
    const res=await fetch('https://stream.radiojar.com/8s5u5tpdtwzuv',{redirect:'manual',signal:AbortSignal.timeout(6000)})
    const url=new URL(res.headers.get('location')||res.url)
    if(!url.hostname.endsWith('.radiojar.com'))throw Error('Radio endpoint unavailable')
    url.protocol='https:'
    return url.href
  },
  power:()=>native('power'),stats,awake,downloads,monitor,copy:s=>clipboard.writeText(s),
  startup:on=>{
    if(typeof on==='boolean'){
      if(!on)app.setLoginItemSettings({openAtLogin:false})
      app.setLoginItemSettings({name:'My Notch',openAtLogin:on})
    }
    return app.getLoginItemSettings().executableWillLaunchAtLogin
  },
  activity:()=>require('./activity')(),
  media:(cmd='info',value=0)=>native('media',cmd,value),
  volume:n=>native('volume',Math.round(Math.min(100,Math.max(0,n)))),
  quick:async cmd=>{
    if(cmd==='focus')return shell.openExternal('ms-settings:quiethours')
    if(!['mic','theme','desktop','lock','record','snip','ocr'].includes(cmd))throw Error('Unavailable action')
    if(cmd==='lock'&&(await dialog.showMessageBox(win,{message:'Lock this computer?',buttons:['Cancel','Lock'],cancelId:0})).response!==1)return
    if(['desktop','record','snip','ocr'].includes(cmd))await new Promise(r=>setTimeout(r,480))
    return native(cmd)
  },
  link:key=>{const url={youtube:'https://www.youtube.com/',notion:'https://www.notion.so/',calendar:'https://calendar.google.com/',folder:app.getPath('downloads')}[key]
    if(url)return key==='folder'?shell.openPath(url):shell.openExternal(url)},
  register:paths=>paths.filter(p=>typeof p==='string'&&path.isAbsolute(p)&&!p.startsWith('\\\\')&&fs.statSync(p,{throwIfNoEntry:false})?.isFile()).map(p=>{known.add(p);return p}),
  choose:async()=>api.register((await dialog.showOpenDialog(win,{properties:['openFile','multiSelections']})).filePaths),
  reveal:p=>shell.showItemInFolder(check([p])[0]),convert,
  share:async files=>{
    check(files)
    try{await native('share',win.getNativeWindowHandle().readBigUInt64LE(),...files);return 'Choose a share destination'}
    catch{await native('copyfiles',...files);return 'Share sheet unavailable. Files copied for pasting.'}
  },
  alert:title=>{if(Notification.isSupported())new Notification({title:'Notch',body:title}).show();shell.beep()},
  quit:()=>app.quit()
}
ipcMain.handle('call',(event,key,...args)=>{
  if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||!Object.hasOwn(api,key))throw Error('Unavailable')
  return api[key](...args)
})
ipcMain.on('region',(_,a)=>{region=a})
ipcMain.on('drag',(e,file)=>{if(known.has(file)&&fs.existsSync(file))e.sender.startDrag({file,icon:icon()})})
app.on('second-instance',()=>show())
app.on('before-quit',()=>{monitor(false);worker?.stdin.end();globalShortcut.unregisterAll()})
app.whenReady().then(async()=>{
  app.setAppUserModelId('Notch.Desktop')
  win=new BrowserWindow({show:false,transparent:true,backgroundColor:'#00000000',frame:false,hasShadow:false,resizable:false,skipTaskbar:true,alwaysOnTop:true,webPreferences:{preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required',spellcheck:false}})
  position()
  win.on('closed',()=>app.quit())
  win.setAlwaysOnTop(true,'screen-saver')
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.session.setPermissionRequestHandler((wc,permission,callback)=>callback(false))

  if(testing){win.webContents.setAudioMuted(true);win.webContents.on('console-message',d=>console.log(d.message))}
  const sound=path.join(app.getPath('userData'),'PrayerCall.mp3')
  const query=fs.statSync(sound,{throwIfNoEntry:false})?.isFile()?{prayerSound:require('node:url').pathToFileURL(sound).href}:{}
  await win.loadFile(path.join(__dirname,'index.html'),{query})
  if(testing){
    win.setOpacity(0.01);win.setIgnoreMouseEvents(true);win.showInactive()
    await require('./verify')(win,api,dialog)
    return app.quit()
  }
  win.showInactive()
  require('electron').powerMonitor.on('resume',()=>send('resume'))
  pointer()
  tray=new Tray(path.join(__dirname,'Notch.ico'));tray.setToolTip('Notch  •  Ctrl + Alt + N')
  const backup=require('./backup')(win,dialog,app,api.startup,shell)
  win.webContents.on('did-start-loading',()=>{
    monitor(false);awake(0);known.clear();youtube(null,null)
  })
  const trayMenu=update=>tray.setContextMenu(Menu.buildFromTemplate([
    {label:'Open Notch',click:()=>show()},{label:'Settings',click:()=>show('settings')},
    ...(update?[update]:[]),
    {label:'Back up My Notch…',click:()=>backup('save')},
    {label:'Restore backup…',click:()=>backup('restore')},
    {label:'Open recovery folder',click:()=>backup('folder')},
    {label:'Hide',click:()=>win.hide()},{type:'separator'},{label:'Quit Notch',click:()=>app.quit()}
  ]))
  if(app.isPackaged)require('./updates').start(app,Notification,backup,trayMenu)
  else trayMenu()
  tray.on('click',()=>show())
  if(!app.getLoginItemSettings().wasOpenedAtLogin)send('welcome')
  screen.on('display-metrics-changed',position);screen.on('display-removed',position)
  globalShortcut.register('Control+Alt+N',()=>{win.show();send('toggle')})
  setInterval(pointer,30)
}).catch(e=>{console.error(e);app.exit(1)})


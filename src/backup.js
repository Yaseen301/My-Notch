const fs=require('node:fs/promises')
const path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')

const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
const maxBytes=20*1024*1024
const text=v=>typeof v==='string'
const flag=v=>typeof v==='boolean'
const count=v=>Number.isSafeInteger(v)&&v>=0
const list=(v,valid)=>Array.isArray(v)&&v.every(valid)
const map=(v,valid)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.values(v).every(valid)
const date=v=>text(v)&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v)
const days=(v,valid)=>map(v,valid)&&Object.keys(v).every(date)
const unique=items=>new Set(items.map(item=>item.id)).size===items.length

// A checksum detects damaged copies. Independently check fields the UI uses.
function valid(s){
  return s&&list(s.habits,h=>count(h.id)&&h.id<s.habits.length&&text(h.label)&&text(h.key)&&count(h.goal)&&h.goal>0&&
    (h.archived===undefined||flag(h.archived)))&&unique(s.habits)&&
    days(s.habitDays,v=>map(v,count)||list(v,n=>n===null||count(n)))&&
    days(s.checks,v=>list(v,text))&&days(s.screenDays,v=>map(v,count))&&days(s.dailyLimits,count)&&
    days(s.today,v=>count(v.count)&&count(v.minutes))&&
    list(s.tasks,t=>text(t.id)&&text(t.title)&&date(t.date)&&[0,1,2].includes(t.status)&&
      ['start','end','project','note'].every(k=>t[k]===undefined||text(t[k])))&&unique(s.tasks)&&
    map(s.finished,t=>date(t.date)&&text(t.title))&&
    list(s.events,e=>date(e.date)&&text(e.name)&&count(e.i)&&e.i<8)&&
    list(s.notes,text)&&s.notes.length>0&&list(s.files,text)&&list(s.dhikr,count)&&count(s.phrase)&&
    ['history','activity','hover','reduce','hanafi','alert','measure','translucentHome'].every(k=>flag(s[k]))&&
    ['limit','focus','short','long','interval','sessions','goal','delay'].every(k=>count(s[k])&&s[k]>0)&&
    Number.isFinite(s.lat)&&Math.abs(s.lat)<=89&&Number.isFinite(s.lon)&&Math.abs(s.lon)<=180&&
    ['Egyptian','MuslimWorldLeague','NorthAmerica','Karachi','UmmAlQura','Dubai','Qatar','Kuwait','Singapore'].includes(s.method)&&
    Number.isFinite(s.scale)&&s.scale>=.8&&s.scale<=1.1&&Number.isFinite(s.volume)&&s.volume>=0&&s.volume<=1&&
    (s.adhanVolume===undefined||Number.isFinite(s.adhanVolume)&&s.adhanVolume>=0&&s.adhanVolume<=1)&&
    count(s.surah)&&s.surah>=1&&s.surah<=114&&count(s.station)&&s.station<4
}

function encode(raw,startup){
  const data={format:'My Notch',version:1,created:new Date().toISOString(),startup,state:JSON.parse(raw)}
  return JSON.stringify({...data,checksum:digest(data)})
}

function decode(raw){
  const {checksum,...data}=JSON.parse(raw)
  if(data.format!=='My Notch'||data.version!==1||checksum!==digest(data)||!flag(data.startup)||
     !Number.isFinite(Date.parse(data.created))||!valid(data.state))throw Error('Invalid backup')
  return data
}

async function write(file,raw,startup){
  const tmp=path.join(path.dirname(file),randomUUID()+'.tmp')
  try{
    const contents=encode(raw,startup)
    decode(contents)
    await fs.writeFile(tmp,contents,{flag:'wx',flush:true})
    if(await fs.readFile(tmp,'utf8')!==contents)throw Error('Incomplete write')
    await fs.rename(tmp,file)
  }finally{await fs.rm(tmp,{force:true})}
}

module.exports=function backups(win,dialog,app,startup,shell){
  const folder=path.join(app.getPath('userData'),'Backups')
  const options={filters:[{name:'My Notch backup',extensions:['notch']}]}
  const stamp=()=>new Date().toISOString().replace(/[:.]/g,'-')
  const info=(message,detail)=>dialog.showMessageBox(win,{message,detail,buttons:['OK']})
  const wc=win.webContents
  const snapshot=()=>wc.executeJavaScript("localStorage.getItem('notch')")
  async function exportFile(){
    const {filePath}=await dialog.showSaveDialog(win,{...options,title:'Back up My Notch',
      defaultPath:path.join(app.getPath('documents'),'My Notch '+stamp()+'.notch')})
    if(!filePath)return
    const file=filePath.toLowerCase().endsWith('.notch')?filePath:filePath+'.notch'
    await write(file,await snapshot(),startup())
    await info('Backup saved',file+'\n\nKeep this private. Copy it to your new PC, then choose Restore backup from the My Notch tray menu.')
  }
  async function restore(){
    const {filePaths}=await dialog.showOpenDialog(win,{...options,title:'Restore My Notch',properties:['openFile']})
    if(!filePaths.length)return
    const file=filePaths[0]
    let data
    try{
      if((await fs.stat(file)).size>maxBytes)throw Error('Too large')
      data=decode(await fs.readFile(file,'utf8'))
    }catch{
      return info('Cannot restore this backup','Choose an intact .notch backup from a compatible version. Nothing was changed.')
    }
    const s=data.state
    const {response}=await dialog.showMessageBox(win,{type:'question',message:'Replace the data on this PC?',
      detail:`Backup from ${new Date(data.created).toLocaleString()} · ${s.habits.length} habits · ${s.tasks.length} tasks\n\nThis replaces your saved data and settings, including startup, clipboard history and AI activity preferences. A recovery copy will be saved first. Only restore a file you trust.`,
      buttons:['Cancel','Restore'],defaultId:0,cancelId:0})
    if(response!==1)return
    await fs.mkdir(folder,{recursive:true})
    const previous=await snapshot(),before=startup()
    await write(path.join(folder,'Before restore '+stamp()+'.notch'),previous,before)
    // Compare and replace in one renderer turn so a concurrent save cannot be lost.
    const updated=await wc.executeJavaScript(`(()=>{
      if(localStorage.notch!==${JSON.stringify(previous)})return false
      localStorage.setItem('notch',${JSON.stringify(JSON.stringify(s))})
      restoring=true
      return true
    })()`)
    if(!updated)return info('Your data changed during restore','No data was replaced. Please try again.')
    wc.session.flushStorageData()
    let warning=''
    try{if(before!==data.startup&&startup(data.startup)!==data.startup)warning='Check Start with Windows in Settings.'}
    catch{warning='Check Start with Windows in Settings.'}
    wc.reload()
    await info('Backup restored',`${warning} Your previous data is in the recovery folder in the tray menu.`.trim())
  }
  let active=false
  return async action=>{
    if(active)return
    active=true
    try{
      if(action==='update'){
        await fs.mkdir(folder,{recursive:true})
        await write(path.join(folder,'Before update '+stamp()+'.notch'),await snapshot(),startup())
        wc.session.flushStorageData()
        return true
      }
      if(!win.isVisible())win.showInactive()
      if(action==='save')await exportFile()
      if(action==='restore')await restore()
      if(action==='folder'){
        await fs.mkdir(folder,{recursive:true})
        if(await shell.openPath(folder))throw Error('Cannot open folder')
      }
    }catch{
      await info('My Notch could not finish','Check that the folder is writable and there is enough free space. Your existing files were kept.')
    }finally{active=false}
  }
}

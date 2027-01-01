const fs=require('node:fs')
const path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {pipeline}=require('node:stream/promises')

const repo='Yaseen301/My-Notch'
const installer='My-Notch-Setup.exe'
const versionPattern=/^v(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/
function release(data,current){
  if(data.draft||data.prerelease||!versionPattern.test(data.tag_name))return
  const tag=data.tag_name
  const local=current.split('.').map(Number),remote=tag.slice(1).split('.').map(Number)
  const diff=remote.findIndex((n,i)=>n!==local[i])
  if(diff===-1||remote[diff]<local[diff])return
  const asset=data.assets.find(a=>a.name===installer&&a.state==='uploaded')
  const url='https://github.com/'+repo+'/releases/download/'+tag+'/'+installer
  if(asset?.browser_download_url!==url||!/^sha256:[0-9a-f]{64}$/.test(asset.digest)||
     !Number.isSafeInteger(asset.size)||asset.size<=0||asset.size>512*1024*1024)throw Error('Invalid release')
  return {tag,url,size:asset.size,digest:asset.digest}
}
async function latest(current){
  const response=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{
    headers:{'User-Agent':'My-Notch'},redirect:'error',signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw Error('Release unavailable')
  return release(await response.json(),current)
}
async function download(update,file){
  const signal=AbortSignal.timeout(600000)
  let response=await fetch(update.url,{redirect:'manual',signal})
  if(response.status===302){
    const location=new URL(response.headers.get('location'))
    if(location.origin!=='https://release-assets.githubusercontent.com')throw Error('Unexpected download host')
    response=await fetch(location,{redirect:'error',signal})
  }
  if(response.status!==200||Number(response.headers.get('content-length'))!==update.size)throw Error('Invalid size')
  await pipeline(response.body,fs.createWriteStream(file,{flags:'wx'}),{signal})
  const hash=createHash('sha256')
  for await(const chunk of fs.createReadStream(file))hash.update(chunk)
  if('sha256:'+hash.digest('hex')!==update.digest)throw Error('Invalid checksum')
}
function setupArgs(dir,pid){
  const args=['/SP-','/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/NOCLOSEAPPLICATIONS',
    '/NOTCHUPDATE='+pid,'/DIR='+dir]
  if(!fs.existsSync(path.join(dir,'unins000.dat')))args.push('/PORTABLE=1')
  return args
}
function start(app,Notification,backup,menu){
  const dir=app.getPath('userData')
  let busy=false,available,notice
  function notify(body,click){
    if(!Notification.isSupported())return
    notice=new Notification({title:'My Notch',body,silent:true})
    if(click)notice.once('click',click)
    notice.show()
  }
  function refresh(){
    menu({label:available?'Install update '+available.tag+' and restart':'Check for updates',
      click:available?()=>install(available):()=>check(true)})
  }
  async function check(manual){
    if(busy)return
    busy=true
    menu({label:'Checking for updates…',enabled:false})
    try{
      const update=await latest(app.getVersion())
      if(update&&available?.tag!==update.tag)notify(update.tag+' is ready. Click to install and restart.',()=>{
        if(available?.tag===update.tag)install(available)
      })
      if(!update&&manual)notify('You’re up to date · v'+app.getVersion())
      available=update
    }catch{if(manual)notify('Could not check for updates. Try again later.')}
    finally{busy=false;refresh()}
  }
  async function install(update){
    if(busy||!update||update!==available)return
    busy=true
    menu({label:'Downloading '+update.tag+'…',enabled:false})
    const file=path.join(dir,'NotchUpdate-'+randomUUID()+'.exe')
    try{
      await download(update,file)
      if(!await backup('update'))throw Error('Backup unavailable')
      const setup=spawn(file,setupArgs(path.dirname(process.execPath),process.pid),
        {detached:true,stdio:'ignore',windowsHide:true,cwd:dir})
      await once(setup,'spawn')
      setup.unref()
      app.quit()
    }catch{
      await fs.promises.rm(file,{force:true}).catch(()=>{})
      notify('Update stopped. Your data is safe. Check your connection and free space, then try again.')
      busy=false
      refresh()
    }
  }
  // The previous installer can still be exiting as the new app starts.
  setTimeout(async()=>{
    for(const name of await fs.promises.readdir(dir).catch(()=>[])){
      if(/^NotchUpdate-[0-9a-f-]{36}\.exe$/.test(name))await fs.promises.unlink(path.join(dir,name)).catch(()=>{})
    }
  },30000)
  check(false)
  setInterval(()=>check(false),6*3600000)
}
module.exports={start,release,latest,download,setupArgs}

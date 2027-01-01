const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline')
const path=require('node:path')

// A delayed clipboard owner can block a read. Keep it off both the UI and the shared Windows service.
function reader(){
  return spawn(path.join(__dirname,'Windows.exe'),['--clipboard'],{windowsHide:true,stdio:['pipe','pipe','ignore']})
}
module.exports=function monitor(emit,start=reader,interval=650){
  let child,pending=0
  function disconnect(){
    const active=child
    child=null
    pending=0
    active?.kill()
  }
  function poll(){
    if(pending){
      if(++pending<8)return
      disconnect()
    }
    if(!child){
      const proc=child=start()
      const failed=()=>{if(child===proc)disconnect()}
      proc.on('error',failed)
      proc.stdin.on('error',failed)
      proc.on('exit',failed)
      createInterface({input:proc.stdout}).on('line',line=>{
        if(child!==proc)return
        pending=0
        let text
        try{text=JSON.parse(line)}catch{return failed()}
        if(typeof text==='string'&&text.length<=32000&&text.trim())emit(text)
      })
    }
    pending=1
    child.stdin.write('\n')
  }
  poll()
  const timer=setInterval(poll,interval)
  return ()=>{clearInterval(timer);disconnect()}
}

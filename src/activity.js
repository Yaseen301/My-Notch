const fs=require('fs'),path=require('path'),os=require('os')
const home=os.homedir()
const cache=new Map()
async function list(dir){
  try{return await fs.promises.readdir(dir,{withFileTypes:true})}catch{return []}
}
// Only retain model counts and a generic step name. Prompts and output never leave the reader.
async function scan(file,source,cutoff){
  const stat=await fs.promises.stat(file)
  if(stat.mtimeMs<cutoff)return
  let row=cache.get(file)
  if(!row||row.end>stat.size)row={source,end:0,counts:{},model:'',step:'Session started',last:0}
  if(row.end===stat.size)return row
  const lines=require('readline').createInterface({input:fs.createReadStream(file,{start:row.end,end:stat.size-1}),crlfDelay:Infinity})
  for await(const line of lines){
    let e
    try{e=JSON.parse(line)}catch{continue}
    const p=e.payload||{},time=Date.parse(e.timestamp)
    if(!time||time<cutoff)continue
    const model=e.type==='turn_context'?p.model:e.type==='assistant'?e.message?.model:null
    if(model&&model!=='<synthetic>'){
      row.model=model;row.counts[model]=(row.counts[model]||0)+1
    }
    row.last=time
    const tool=p.name||e.message?.content?.[0]?.name
    if(tool)row.step=/read|search|grep|find/i.test(tool)?'Reading files':/write|edit|patch/i.test(tool)?'Editing files':'Running a tool'
    else if(p.type==='task_complete'||e.message?.stop_reason==='end_turn')row.step='Completed'
    else if(p.type==='user_message'||e.type==='user')row.step='Request received'
    else if(p.type==='agent_message'||e.type==='assistant')row.step='Writing a response'
  }
  row.end=stat.size;cache.set(file,row)
  return row
}
module.exports=async function activity(){
  const cutoff=Date.now()-7*86400000,items=[],counts={}
  async function collect(dir,source){
    for(const entry of await list(dir)){
      if(!entry.isFile()||!entry.name.endsWith('.jsonl'))continue
      const row=await scan(path.join(dir,entry.name),source,cutoff).catch(()=>null)
      if(!row?.model||row.last<cutoff)continue
      items.push({source,model:row.model,step:row.step,last:row.last})
      for(const [key,n] of Object.entries(row.counts))counts[key]=(counts[key]||0)+n
    }
  }
  for(let i=0;i<=7;i++){
    const date=new Date(Date.now()-86400000*i).toISOString().slice(0,10).split('-')
    await collect(path.join(process.env.CODEX_HOME||path.join(home,'.codex'),'sessions',...date),'Codex')
  }
  const base=path.join(home,'.claude','projects')
  for(const project of await list(base))if(project.isDirectory())await collect(path.join(base,project.name),'Claude Code')
  return {items:items.sort((a,b)=>b.last-a.last).slice(0,4),counts}
}

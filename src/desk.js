let recent=[],clips=[],note=0,selection=[],dropLeave
const base=file=>file.split(/[\\/]/).pop()
function fileTile(file,i,time){
  let type=base(file).split('.').pop().toLowerCase()
  let [ico,c]=/^(jpg|jpeg|png|bmp|svg|webp|gif)$/.test(type)?['file-image',colors[1]]:/^(zip|rar|7z|tar)$/.test(type)?['file-archive','#888']:/^(mov|mp4|mkv|avi)$/.test(type)?['file-video',colors[4]]:/^(wav|mp3|m4a|flac)$/.test(type)?['file-music',colors[3]]:['file-text',type==='pdf'?'#f4324e':colors[1]]
  return `<div class="file ${selection.includes(file)||time&&state.files.includes(file)?'selected':''}" draggable="true" data-file="${esc(file)}">${btn((time?'stash:':'select:')+i,time?'Keep '+base(file):base(file)+' · Double-click to show in Explorer',`<div class="paper" style="color:${c}">${icon(ico,18)}</div><b class="cut">${esc(base(file))}</b>${time?'<small>'+elapsed(now()-time)+'</small>':''}`,'col')}${time?'':ib('remove:'+i,'Remove from shelf','x','remove',9)}</div>`
}
panels.files=()=>card(`<div class="row">${tag('inbox','Files')}<span class="chip">${state.files.length}</span>
<small id="selectedCount">${selection.length?selection.length+' selected':''}</small><span class="right"></span>${ib('choose','Add files','plus','soft')+ib('share','Share selection or all files','share','soft')+ib('convert','Convert selection or all files','refresh-cw','soft')+ib('clear','Remove from shelf only','trash-2','soft')}</div><div class="strip grow">${state.files.map((file,i)=>fileTile(file,i)).join('')||btn('choose','Add files',icon('inbox',20)+'Drop files here or click to browse','empty')}</div>`)
panels.downloads=()=>card(`<div class="row">${tag('circle-arrow-down','Recent downloads')}<small class="right">Click any file to keep it on the shelf.</small>${btn('link:folder','Open Downloads',icon('folder-open',11)+'Open folder','chip')}</div><div class="strip grow">${recent.map(({file,time},i)=>fileTile(file,i,time)).join('')||'<div class="empty">No recent downloads</div>'}</div>`)
panels.drop=()=>['Convert','Share','Keep here'].map((title,i)=>`<div class="zone col center" data-zone="${i}"><span class="soft">${icon(['refresh-cw','share','inbox'][i],16)}</span><h3>${title}</h3><small>${['Change file type','Choose a destination','Save to the shelf'][i]}</small></div>`).join('')
function stash(files){
  if(!files?.length)return toast('Choose a local file.')
  state.files=[...new Set([...files,...state.files])];selection=[];save()
  if(page==='downloads'){render();toast('Added to Files')}else go('files')
}
function chosenFiles(){return selection.length?selection:state.files}
Object.assign(actions,{
  choose:async()=>{const files=await modal('choose');if(files?.length)stash(files)},
  select:i=>{const p=state.files[i];selection=selection.includes(p)?selection.filter(x=>x!==p):[...selection,p];$$('.file')[i].classList.toggle('selected',selection.includes(p));$('#selectedCount').textContent=selection.length?selection.length+' selected':''},
  remove:i=>{state.files.splice(i,1);selection=selection.filter(x=>state.files.includes(x));change()},
  clear:()=>{state.files=state.files.filter(x=>selection.length&&!selection.includes(x));selection=[];change()},
  share:async()=>{const msg=await modal('share',chosenFiles());if(msg)toast(msg)},
  convert:async()=>{const file=await modal('convert',chosenFiles());if(file)stash([file])},
  stash:i=>stash([recent[i].file])
})
document.addEventListener('dblclick',e=>{let file=e.target.closest('[data-file]');if(file&&page==='files')call('reveal',file.dataset.file)})
document.addEventListener('dragstart',e=>{
  const tile=e.target.closest('.file')
  if(tile){e.preventDefault();desktop.drag(tile.dataset.file)}
})
function stopDrag(){
  dragging=false
  if(page==='drop')go('files')
  leave()
}
document.addEventListener('dragover',e=>{
  e.preventDefault()
  if(!e.dataTransfer.types.includes('Files'))return
  dragging=true;clearTimeout(dropLeave)
  if(!open||(page!=='drop'&&page!=='files'))go('drop')
  const hit=e.target.closest('.zone')||$('.zone:last-child')
  $$('.zone').forEach(el=>el.classList.toggle('highlight',hit===el))
  e.dataTransfer.dropEffect='copy'
})
document.addEventListener('dragleave',e=>{if(!e.relatedTarget&&dragging)dropLeave=setTimeout(stopDrag,220)})
document.addEventListener('drop',async e=>{
  e.preventDefault();clearTimeout(dropLeave)
  const zone=e.target.closest('.zone')?.dataset.zone
  const files=await call('register',[...e.dataTransfer.files].map(file=>desktop.path(file)))
  stopDrag()
  if(!files?.length)return toast('Drop a local file, not a folder.')
  if(zone==='0'||zone==='1'){
    const result=await modal(zone==='0'?'convert':'share',files)
    if(result)zone==='0'?stash([result]):toast(result)
  }else stash(files)
})
function addClip(s){if(clips[0]===s)return;clips=[s,...clips.filter(c=>c!==s)].slice(0,32);if(open&&page==='clips')render()}
panels.clips=()=>state.history?`<div class="clipgrid scroll grow">${clips.map((s,i)=>btn('clip:'+i,'Copy this text',`<span style="color:${/^#[0-9a-f]{6}$/i.test(s)?s:'inherit'}">${esc(s.slice(0,256))}</span>`,'clip')).join('')||'<div class="empty">Copied text will appear here.</div>'}</div><div class="row spread"><small>Session history · Text stays in memory until you clear it or quit.</small>${pill('clearClips','Clear all')}</div>`:card(`<div class="empty">${icon('clipboard',22)}<b>Clipboard history is off</b><small>Keep the last 32 copied texts in memory. This can include sensitive information.</small>${pill('enableClips','Enable clipboard history')}</div>`)
panels.notes=()=>card(`<div class="row">${tag('sticky-note','Quick notes')}${ib('newNote','New note','plus','soft primary')}<div class="row strip grow">${state.notes.map((s,i)=>pill('note:'+i,s.split('\n')[0].slice(0,22)||'Untitled',i===note)).join('')}</div><small id="chars">${state.notes[note].length} characters</small>${ib('copyNote','Copy note','copy')+ib('deleteNote','Delete note','x')}</div><textarea id="note" class="grow" placeholder="Write a note…" aria-label="Note text">${esc(state.notes[note])}</textarea>`)
let undoNote=null
Object.assign(actions,{
  enableClips:()=>{state.history=true;call('monitor',true);change()},
  clip:i=>{call('copy',clips[i]);toast('Copied')},clearClips:()=>{clips=[];render()},
  newNote:()=>{state.notes.unshift('');note=0;change();$('#note').focus()},
  note:i=>{note=+i;render()},copyNote:()=>{call('copy',state.notes[note]);toast('Note copied')},
  deleteNote:()=>{undoNote=state.notes.splice(note,1)[0];if(!state.notes.length)state.notes=[''];note=0;change();toast('Note removed · Ctrl + Z to restore')}
})
document.addEventListener('keydown',e=>{if(page==='notes'&&e.ctrlKey&&e.key==='z'&&undoNote!==null&&e.target.id!=='note'){state.notes.unshift(undoNote);note=0;undoNote=null;change()}})
document.addEventListener('input',e=>{
  if(e.target.id==='note'){
    const val=e.target.value;state.notes[note]=val;undoNote=null;save()
    $('#chars').textContent=val.length+' characters'
    $('[data-a="note:'+note+'"]').textContent=val.split('\n')[0].slice(0,22)||'Untitled'
  }
})
let usage={},samples=[[],[],[]],sampling=false,activity={counts:{},items:[]},scanning=false
async function systemUpdate(){
  if(sampling)return
  sampling=true
  const data=await call('stats')
  sampling=false
  if(!data)return
  usage=data
  ;[data.cpu,data.gpu,data.down].forEach((n,i)=>{if(n!=null&&n>=0){samples[i].push(n);if(samples[i].length>30)samples[i].shift()}})
  if(open&&page==='system')render()

}
const spark=(i,c,w,h)=>graph(samples[i].length>1?samples[i]:[0,samples[i][0]||0],c,w,h,i===2?Math.max(10,...samples[i]):100)
function miniStats(){return [0,1,2].map((j)=>`<div class="row">${spark(j,[colors[1],colors[0],colors[4]][j],75,31)}<small>${['CPU','GPU','Network'][j]}</small></div>`).join('')}
function speed(v){return v==null?'—':v>=1024?(v/1024).toFixed(1)+' MB/s':Math.round(v)+' KB/s'}
panels.system=()=>{
  const u=usage
  return [['CPU','cpu',u.cpu==null?'…':u.cpu+'%','Processor',colors[0],spark(0,colors[0],145,29)],
    ['GPU','memory-stick',u.gpu>=0?u.gpu+'%':'—','3D graphics',colors[3],spark(1,colors[3],145,29)],
    ['Memory','memory-stick',u.ram?u.ram+' GB':'…','of '+(u.total||'—')+' GB',colors[1],bar(percent(u.ram,u.total),colors[1])],
    ['Network','globe','↓ '+speed(u.down),'↑ '+speed(u.up),colors[2],spark(2,colors[2],145,29)],
    ['Device','laptop',u.free!=null?u.free+' GB free':'…','of '+(u.size||'—')+' GB'+(u.health?' · Battery '+u.health+'%':'')+(u.temp?' · '+u.temp+' °C':''),'white',bar(percent(u.size-u.free,u.size),'white')]
  ].map(([label,i,value,desc,c,g])=>card(`${tag(i,label)}<div class="grow col" style="justify-content:center"><strong style="color:${c}">${value}</strong><small>${desc}</small></div>${g}`)).join('')
}
async function updateAI(){
  if(scanning||!state.activity)return
  scanning=true;const data=await call('activity');scanning=false
  if(data&&state.activity){activity=data;if(page==='ai'&&open)render()}
}
panels.ai=()=>{
  const models=Object.entries(activity.counts).sort((a,b)=>b[1]-a[1])
  let [current,...others]=activity.items
  return card(tag('chart-no-axes-column','Models · Last 7 days')+'<div class="col grow scroll">'+models.map(([model,count],i)=>`<div class="col"><div class="row spread"><b>${esc(model)}</b>${count}</div>${bar(percent(count,models[0][1]),i%2?colors[5]:colors[0])}</div>`).join('')+'</div><small>Codex turns and Claude assistant messages</small>','info')+
  card(current?`<div class="row"><span class="aiLogo">${icon('sparkles',17,true)}</span><div><h2>${esc(current.model)}</h2><small>${current.source}</small></div><span class="right green">${now()-current.last<90000&&current.step!=='Completed'?'● Active':elapsed(now()-current.last)}</span></div><div class="empty">${icon('activity',20)}<h3>${esc(current.step)}</h3></div>
    ${others.slice(0,2).map(r=>`<div class="chip row spread"><b>${esc(r.model)} · ${r.source}</b><small>${esc(r.step)} · ${elapsed(now()-r.last)}</small></div>`).join('')}`:
    `<div class="empty"><span class="aiLogo">${icon('sparkles',17,true)}</span><h3>${state.activity?'Waiting for local activity':'See what your coding assistants are doing'}</h3><small>Read local Codex and Claude Code session logs to show models, steps and activity. Nothing is uploaded.</small>${state.activity?pill('rescan','Refresh'):pill('enableAI','Enable local activity')}</div>`)
}
actions.enableAI=()=>{state.activity=true;change();updateAI()}
actions.rescan=updateAI


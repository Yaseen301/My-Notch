const {contextBridge,ipcRenderer,webUtils}=require('electron')
contextBridge.exposeInMainWorld('desktop',{
  call:(...args)=>ipcRenderer.invoke('call',...args),
  listen:fn=>ipcRenderer.on('event',(_,key,value)=>fn(key,value)),
  region:(...args)=>ipcRenderer.send('region',args),
  path:file=>webUtils.getPathForFile(file),
  drag:file=>ipcRenderer.send('drag',file)
})

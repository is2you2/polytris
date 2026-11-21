const { contextBridge,ipcRenderer }=require('electron');
let systemLanguages=[];
try{
 const value=process.argv.find(arg=>arg.startsWith('--polytris-system-languages='));
 const parsed=JSON.parse(decodeURIComponent(value?.slice('--polytris-system-languages='.length)??'[]'));
 if(Array.isArray(parsed)&&parsed.every(language=>typeof language==='string'))systemLanguages=parsed;
}catch{/* The client falls back to browser language detection. */}
// Keep this bridge independent from the future Steam leaderboard bridge.
contextBridge.exposeInMainWorld('polytrisDesktop',Object.freeze({storage:Object.freeze({getItem:key=>ipcRenderer.sendSync('polytris:storage','get',key),setItem:(key,value)=>{if(ipcRenderer.sendSync('polytris:storage','set',key,value)!==true)throw new Error('Desktop storage write failed');}}),systemLanguages:Object.freeze(systemLanguages),quit:()=>ipcRenderer.send('polytris:quit')}));

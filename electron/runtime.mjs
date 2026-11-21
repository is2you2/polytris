import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { createPolytrisServer } from '../server/app.js';

export function desktopPort(value='8100'){
 if(!/^\d+$/.test(String(value)))throw new Error('POLYTRIS_PORT must be an integer between 0 and 65535.');
 const port=Number(value);if(port>65535)throw new Error('POLYTRIS_PORT must be an integer between 0 and 65535.');return port;
}
/** Electron's main process owns the server; no separately installed Node runtime is needed. */
export async function startDesktopServer({appRoot,userData,port=8100}){
 const staticDir=join(appRoot,'server','build');
 try{await access(join(staticDir,'index.html'));}catch{throw new Error('The game build is missing. Run npm run build:server first.');}
 const server=createPolytrisServer({staticDir,rtcSettingsPath:join(userData,'server','rtc-settings.json')});
 let info;
 try{info=await server.start({host:'0.0.0.0',port});}catch(error){await server.stop();throw error;}
 let stopping;
 return {origin:`http://127.0.0.1:${info.port}`,port:info.port,stop(){
  if(!stopping){const timeout=setTimeout(()=>server.http.closeAllConnections(),1500);timeout.unref();stopping=server.stop().finally(()=>clearTimeout(timeout));}
  return stopping;
 }};
}
/** Only the game's own top-level renderer may request a native operation. */
export function trustedGameFrame(event,window,origin){
 if(!window||window.isDestroyed()||event.sender!==window.webContents||event.senderFrame!==window.webContents.mainFrame)return false;
 try{return new URL(event.senderFrame.url).origin===origin;}catch{return false;}
}

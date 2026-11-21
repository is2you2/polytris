import { app,BrowserWindow,Menu,dialog,ipcMain } from 'electron';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDesktopStorage } from './storage.mjs';
import { desktopPort,startDesktopServer,trustedGameFrame } from './runtime.mjs';

const appRoot=fileURLToPath(new URL('../',import.meta.url));
let storage,mainWindow,runtime,quitting=false,starting,exitCode=0;
// The data directory override is useful for isolated desktop testing.
if(process.env.POLYTRIS_USER_DATA_DIR)app.setPath('userData',process.env.POLYTRIS_USER_DATA_DIR);
app.setName('POLYTRIS');

async function openGame(){
 if(mainWindow&&!mainWindow.isDestroyed()){if(mainWindow.isMinimized())mainWindow.restore();mainWindow.focus();return;}
 if(!runtime||quitting)return;
 const window=new BrowserWindow({
  title:'POLYTRIS',width:1280,height:800,minWidth:640,minHeight:360,
  show:false,fullscreen:!process.argv.includes('--windowed'),autoHideMenuBar:true,backgroundColor:'#191329',
  webPreferences:{preload:join(appRoot,'electron','preload.cjs'),additionalArguments:[`--polytris-system-languages=${encodeURIComponent(JSON.stringify(app.getPreferredSystemLanguages()))}`],contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'}
 });
 mainWindow=window;window.setMenu(null);
 window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 window.webContents.on('will-navigate',(event,url)=>{try{if(new URL(url).origin!==runtime.origin)event.preventDefault();}catch{event.preventDefault();}});
 window.webContents.on('before-input-event',(event,input)=>{if(input.type==='keyDown'&&input.key==='F11'&&!input.isAutoRepeat){event.preventDefault();window.setFullScreen(!window.isFullScreen());}});
 window.once('ready-to-show',()=>{if(!window.isDestroyed()){window.show();window.focus();}});
 window.on('closed',()=>{if(mainWindow===window)mainWindow=undefined;});
 await window.loadURL(runtime.origin);
 if(process.argv.includes('--devtools'))window.webContents.openDevTools({mode:'detach'});
}

async function startup(){
 try{
  Menu.setApplicationMenu(null);
  storage=createDesktopStorage(app.getPath('userData'));
  runtime=await startDesktopServer({appRoot,userData:app.getPath('userData'),port:desktopPort(process.env.POLYTRIS_PORT)});
  console.log(`POLYTRIS desktop server: ${runtime.origin}`);
  if(quitting)return;
  await openGame();
 }catch(error){
  if(!quitting){
   console.error('POLYTRIS startup failed:',error);
   const message=error.code==='EADDRINUSE'?`Port ${process.env.POLYTRIS_PORT} is already in use. Close the existing Polytris/Vite/Node server or choose another POLYTRIS_PORT.`:error.message;
   dialog.showErrorBox('POLYTRIS could not start',message);exitCode=1;app.quit();
  }
 }
}

if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',()=>{if(mainWindow){if(mainWindow.isMinimized())mainWindow.restore();mainWindow.show();mainWindow.focus();}});
 ipcMain.on('polytris:storage',(event,operation,key,value)=>{
  if(!runtime||!storage||!trustedGameFrame(event,mainWindow,runtime.origin)){event.returnValue=null;return;}
  try{event.returnValue=operation==='get'?storage.getItem(key):operation==='set'?storage.setItem(key,value):null;}catch(error){console.error('POLYTRIS storage failed:',error);event.returnValue=null;}
 });
 ipcMain.on('polytris:quit',event=>{if(runtime&&trustedGameFrame(event,mainWindow,runtime.origin))app.quit();});
 app.on('window-all-closed',()=>app.quit());
 app.on('activate',()=>{if(runtime&&!quitting)void openGame().catch(error=>{console.error(error);app.quit();});});
 app.on('before-quit',event=>{
  if(quitting)return;
  event.preventDefault();quitting=true;
  try{storage?.flush();}catch(error){console.error('POLYTRIS save failed:',error);exitCode=1;}
  // Startup may still be binding its socket; always wait for ownership before cleanup.
  void Promise.resolve(starting).then(()=>runtime?.stop()).catch(error=>console.error('POLYTRIS shutdown failed:',error)).finally(()=>{if(exitCode)app.exit(exitCode);else app.quit();});
 });
 starting=app.whenReady().then(startup);
}

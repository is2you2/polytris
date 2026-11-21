import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
const keys=new Set(['polytris-settings','polytris-language','polytris-tutorials-v1','polytris-best-score','polytris-solo-records-v1','polytris-versus-records-v1','polytris-coop-records-v1']);
/** Keep game saves independent from HTTP origins. Batch writes outside gameplay IPC. */
export function createDesktopStorage(userData){
 const path=join(userData,'game-storage.json');let values=Object.create(null),timer,dirty=false;
 try{const saved=JSON.parse(readFileSync(path,'utf8'));for(const key of keys)if(typeof saved?.[key]==='string')values[key]=saved[key];}
 catch(error){if(error.code!=='ENOENT')throw error;}
 function flush(){
  clearTimeout(timer);timer=undefined;if(!dirty)return;
  mkdirSync(userData,{recursive:true});writeFileSync(path+'.tmp',JSON.stringify(values),'utf8');renameSync(path+'.tmp',path);dirty=false;
 }
 return {
  getItem(key){return keys.has(key)?values[key]??null:null;},
  setItem(key,value){
   if(!keys.has(key)||typeof value!=='string')return false;
   values[key]=value;dirty=true;
   if(!timer){timer=setTimeout(()=>{timer=undefined;try{flush();}catch(error){console.error('POLYTRIS save failed:',error);}},200);timer.unref();}
   return true;
  },
  flush
 };
}

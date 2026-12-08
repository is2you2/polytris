import {connectEmberModule} from './ember-module.ts';
import {polytrisDescriptor} from './polytris-descriptor.ts';
import type {Settings} from './settings.svelte.ts';
type Session=Awaited<ReturnType<typeof connectEmberModule>>;
let pending:Promise<Session>|undefined;
/** One MessagePort belongs to the page, not to a multiplayer room. */
export function getEmberSession(){return pending??=connectEmberModule();}
export function initializeEmberInput(settings:Settings){
 let stopped=false,api:Session|undefined,detach:(()=>void)|undefined;
 if(window.parent!==window)void getEmberSession().then(async session=>{
  if(stopped)return;api=session;
  detach=session.onEvent(event=>{
   if(event.type==='input-configuration')settings.applyEmberInput(event.config);
   if(event.type==='input-settings')settings.inputSuspended=event.open!==false;
  });
  await session.request('describe',{descriptor:polytrisDescriptor});
 }).catch(error=>{if(!stopped)console.warn('[Polytris / Ember input]',error);});
 return()=>{stopped=true;detach?.();api?.dispose();pending=undefined;settings.inputSuspended=false;settings.applyEmberInput(null);};
}

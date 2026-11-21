import { clientStorage } from './client-storage.ts';
import type { Mode } from './app.svelte.ts';
export const TUTORIAL_STORAGE_KEY='polytris-tutorials-v1';
type StoragePort=Pick<Storage,'getItem'|'setItem'>;
/** Acknowledgement is per mode and per device; failed storage still remembers this session. */
export function createTutorialHistory(storage:()=>StoragePort|undefined=()=>clientStorage()){
 const seen=new Set<Mode>();let loaded=false;
 function load(){if(loaded)return;loaded=true;try{const data=JSON.parse(storage()?.getItem(TUTORIAL_STORAGE_KEY)??'null');for(const mode of ['single','versus','coop'] as const)if(data?.[mode]===true)seen.add(mode);}catch{/* Keep session defaults. */}}
 return {
  has(mode:Mode){load();return seen.has(mode);},
  complete(mode:Mode){load();seen.add(mode);try{storage()?.setItem(TUTORIAL_STORAGE_KEY,JSON.stringify(Object.fromEntries([...seen].map(id=>[id,true]))));}catch{/* Session acknowledgement remains valid. */}}
 };
}
export type TutorialHistory=ReturnType<typeof createTutorialHistory>;

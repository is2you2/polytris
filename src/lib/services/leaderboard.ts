import type { Shape } from './game-rules.js';
import { validBlock } from './block-collection.ts';
import { encodeDetails } from './leaderboard-details.ts';
/** Bump the board name when scoring/progression rules change; old rankings stay separate. */
export const SOLO_BOARD = 'polytris_solo_score_v1';
export type RecordMode='single'|'versus'|'coop';
export const MODE_BOARDS={single:SOLO_BOARD,versus:'polytris_versus_score_v1',coop:'polytris_coop_score_v1'} as const;
export const recordKey=(mode:RecordMode)=>mode==='single'?RECORDS_KEY:`polytris-${mode}-records-v1`;
export const RECORDS_KEY = 'polytris-solo-records-v1';
export const MAX_SCORE = 2_147_483_647;
export type LeaderboardScope = 'global' | 'friends' | 'around-user';
export type RunRecord = { mode?:RecordMode; rows?:number; id:string; score:number; lines:number; combo:number; level:number; recordedAt:number; block?:Shape };
export type LeaderboardEntry = { id:string; rank:number; name:string; score:number; lines:number; combo:number; level:number; recordedAt?:number; isSelf:boolean; block?:Shape };
/** Electron preload exposes only this application-specific contract, never publisher keys or native handles. */
export type SteamLeaderboardBridge = {
 list(request:{board:typeof MODE_BOARDS[RecordMode];scope:LeaderboardScope;limit:number}):Promise<LeaderboardEntry[]>;
 submit(request:{board:typeof MODE_BOARDS[RecordMode];score:number;details:number[]}):Promise<{changed:boolean;rank:number}>;
};
export interface RecordStorage { getItem(key:string):string|null; setItem(key:string,value:string):void }
function nonnegative(value:unknown):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=MAX_SCORE;}
export function validRun(value:unknown):value is RunRecord {
 if(!value||typeof value!=='object')return false;
 const r=value as Partial<RunRecord>;
 return (r.rows===undefined||(Number.isInteger(r.rows)&&r.rows>=20&&r.rows<=32))&&(r.mode===undefined||['single','versus','coop'].includes(r.mode))&&typeof r.id==='string'&&r.id.length>0&&r.id.length<=100&&nonnegative(r.score)&&nonnegative(r.lines)&&nonnegative(r.combo)&&nonnegative(r.level)&&r.level>0&&typeof r.recordedAt==='number'&&Number.isSafeInteger(r.recordedAt)&&r.recordedAt>0&&(r.block===undefined||validBlock(r.block));
}
export function loadRuns(storage?:RecordStorage,mode:RecordMode='single'):RunRecord[]{
 try{const parsed:unknown=JSON.parse(storage?.getItem(recordKey(mode))??'[]');return Array.isArray(parsed)?parsed.filter(validRun).filter(run=>(run.mode??'single')===mode).sort((a,b)=>b.score-a.score||a.recordedAt-b.recordedAt).slice(0,20):[];}catch{return [];}
}
export function saveRun(storage:RecordStorage|undefined,run:RunRecord):RunRecord[]{
 if(!validRun(run))throw new Error('Invalid run record');
 const mode=run.mode??'single';
 const runs=loadRuns(storage,mode);if(!runs.some(r=>r.id===run.id))runs.push(run);
 runs.sort((a,b)=>b.score-a.score||a.recordedAt-b.recordedAt);const top=runs.slice(0,20);
 try{storage?.setItem(recordKey(mode),JSON.stringify(top));}catch{/* Storage unavailable: caller can retain the returned session records. */}
 return top;
}
export function localEntries(runs:RunRecord[]):LeaderboardEntry[]{
 return runs.slice(0,10).map((r,index)=>({...r,rank:index+1,name:'나의 한 판',isSelf:true}));
}
export async function steamEntries(bridge:SteamLeaderboardBridge,scope:LeaderboardScope,mode:RecordMode='single'):Promise<LeaderboardEntry[]>{
 const entries=await bridge.list({board:MODE_BOARDS[mode],scope,limit:10});
 if(!Array.isArray(entries)||!entries.every(e=>e&&typeof e.id==='string'&&typeof e.name==='string'&&nonnegative(e.score)&&nonnegative(e.lines)&&nonnegative(e.combo)&&nonnegative(e.level)&&Number.isInteger(e.rank)&&e.rank>0&&typeof e.isSelf==='boolean'&&(e.block===undefined||validBlock(e.block))))throw new Error('Invalid Steam leaderboard response');
 return entries;
}
export async function submitSteamRun(bridge:SteamLeaderboardBridge,run:RunRecord){
 if(!validRun(run))throw new Error('Invalid run record');
 // Versioned details also contain the chosen silhouette. Native code uses KeepBest.
 return bridge.submit({board:MODE_BOARDS[run.mode??'single'],score:run.score,details:encodeDetails(run)});
}
export function browserStorage():RecordStorage|undefined{
 try{return typeof localStorage==='undefined'?undefined:localStorage;}catch{return undefined;}
}
export function steamBridge():SteamLeaderboardBridge|undefined{
 return typeof window==='undefined'?undefined:window.polytris?.leaderboard;
}

let runCounter=0;
export function newRunId():string{
 return globalThis.crypto?.randomUUID?.()??`local-${Date.now().toString(36)}-${(++runCounter).toString(36)}-${typeof performance==='undefined'?0:performance.now().toFixed(3)}`;
}

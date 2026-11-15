import { browserStorage, loadRuns, localEntries, steamBridge, steamEntries, type LeaderboardEntry, type LeaderboardScope, type RecordMode } from './leaderboard.ts';
export function createLeaderboard(){
 let entries=$state<LeaderboardEntry[]>([]);
 let loading=$state(false);
 let provider=$state<'local'|'steam'>('local');
 let error=$state('');
 let scope=$state<LeaderboardScope>('global');
 let mode=$state<RecordMode>('single');
 let request=0;
 return {
  get mode(){return mode;},get entries(){return entries;},get loading(){return loading;},get provider(){return provider;},get error(){return error;},get scope(){return scope;},
  async load(next:LeaderboardScope='global',nextMode:RecordMode=mode){
   const id=++request;scope=next;mode=nextMode;entries=[];loading=true;error='';
   const bridge=steamBridge();provider=bridge?'steam':'local';
   try{const result=bridge?await steamEntries(bridge,next,nextMode):localEntries(loadRuns(browserStorage(),nextMode));if(id===request)entries=result;}
   catch{if(id===request){entries=[];error='기록을 불러오지 못했어요. 잠시 후 다시 눌러주세요.';}}
   finally{if(id===request)loading=false;}
  }
 };
}

import { newGame, complexShape, dimensions, fits } from '../src/lib/services/game-rules.ts';
import { seededRandom } from '../src/lib/services/game-random.ts';
import { planBot } from '../src/lib/services/bot-planner.ts';
export function botCases(){
 const cases=[];
 for(const cells of [4,5,6,7,8,12,20])for(const pile of [0,5,9])for(let variant=0;variant<3;variant++){
  const seed=cells*1000+pile*10+variant,random=seededRandom(seed),state=newGame({mode:'versus',seed});
  const shape=complexShape(cells,random);if(cells>8)shape.garbage=true;
  const heights=Array.from({length:10},()=>pile?Math.max(0,pile-Math.floor(random()*4)):0);
  // Column stacks and a reproducible mixture of holes under their surface.
  for(let x=0;x<10;x++)for(let y=20-heights[x];y<20;y++)if(y===20-heights[x]||random()>.12)state.board[y][x]='blue';
  state.active={...shape,x:Math.floor((10-dimensions(shape.cells).width)/2),y:0};
  if(!fits(state.board,state.active))throw new Error('Invalid benchmark spawn');
  cases.push({cells,pile,variant,state});
 }
 return cases;
}
const percentile=(values,p)=>values[Math.min(values.length-1,Math.floor(values.length*p))];
export function benchmarkBots(repeats=2){
 const cases=botCases(),result=[];
 for(const level of ['easy','normal','hard']){
  // Warm the JIT before collecting samples. Cold startup is reported separately.
  const coldStart=performance.now();planBot(cases[0].state,level);const coldMs=performance.now()-coldStart;
  for(const sample of cases.slice(0,6))planBot(sample.state,level);
  const rows=[];
  for(let repeat=0;repeat<repeats;repeat++)for(const sample of cases){
   const start=performance.now(),plan=planBot(sample.state,level),ms=performance.now()-start;
   rows.push({cells:sample.cells,pile:sample.pile,ms,nodes:plan?.nodes??0,placements:plan?.placements??0,truncated:plan?.truncated??false,found:Boolean(plan)});
  }
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
  result.push({level,samples:rows.length,coldMs,medianMs:percentile(times,.5),p95Ms:percentile(times,.95),maxMs:times.at(-1),noPlan:rows.filter(r=>!r.found).length,truncated:rows.filter(r=>r.truncated).length,bySize:[4,5,6,7,8,12,20].map(cells=>{const group=rows.filter(r=>r.cells===cells),t=group.map(r=>r.ms).sort((a,b)=>a-b);return {cells,medianMs:percentile(t,.5),p95Ms:percentile(t,.95),maxNodes:Math.max(...group.map(r=>r.nodes)),maxPlacements:Math.max(...group.map(r=>r.placements))};})});
 }
 return result;
}

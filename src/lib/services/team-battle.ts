import {TEAM_IDS,type Team} from './multiplayer-limits.ts';
import {createVersusMatch,type MatchPlayer,type MatchResult} from './computer-match.ts';
import type {AttackPressure} from './attack-pressure.ts';
import type {createCoopGame} from './coop-game.svelte.ts';
type TeamGame=ReturnType<typeof createCoopGame>;
/** One cooperative world per team; inter-team attacks and victory operate on worlds. */
export function createTeamBattle(roster:number[],assignments:Readonly<Record<number,Team>>,seed:number,makeGame:(members:number[],seed:number,team:Team)=>TeamGame){
 const groups=TEAM_IDS.flatMap(team=>{const members=roster.filter(id=>assignments[id]===team);return members.length?[{team,members,game:makeGame(members,seed,team)}]:[];});
 if(groups.length<2||roster.some(id=>!TEAM_IDS.includes(assignments[id])))throw new RangeError('A team battle needs 2–4 occupied teams');
 const byPlayer=new Map(groups.flatMap(group=>group.members.map(id=>[id,group] as const)));
 const ports:MatchPlayer[]=groups.map(({game})=>({get state(){return game.teamState;},receive:(...args)=>game.receive(...args),adjustExperience:delta=>game.adjustExperience(delta),end:()=>game.end(),act:action=>action==='drop'?game.forceDrop():game.act(game.playerIds[0],action),forceDrop:()=>game.forceDrop()}));
 const match=createVersusMatch(ports,seed);
 return {
  groups,teamNames:groups.map(g=>g.team),group(id:number){const group=byPlayer.get(id);if(!group)throw Error('Unknown team controller');return group;},
  get results():Record<number,MatchResult>|null{return match.results?Object.fromEntries(roster.map(id=>[id,match.results![groups.indexOf(byPlayer.get(id)!)]])):null;},
  get pressures():Record<number,AttackPressure>{const values=match.pressures;return Object.fromEntries(groups.flatMap((g,i)=>g.members.map(id=>[id,values[i]])));},
  tick(elapsed:number){if(!match.results){groups.forEach(g=>g.game.tick(elapsed));match.tick(elapsed);}},
  resolve(){return match.resolve();},
  pause(){groups.forEach(g=>g.game.pause());},
  togglePause(){groups.forEach(g=>g.game.togglePause());}
 };
}

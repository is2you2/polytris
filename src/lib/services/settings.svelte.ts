import {emberBindings} from './ember-controls.ts';
import { clientStorage } from './client-storage.ts';
import { defaultPad, validKeyboard, validPad, type KeyboardBindings } from './control-bindings.ts';
import { defaultKeyboards, defaultPlayers, validPlayers, assignDevice } from './local-controls.ts';
import type { ControllerButton } from './controller-input.ts';
export function createSettings() {
	let keyboards=$state<KeyboardBindings[]>(defaultKeyboards());
 let players=$state(defaultPlayers());
 let soundVolume=$state(1);
 let legacy=$state(false);
 let ember=$state<ReturnType<typeof emberBindings>>(null),inputSuspended=$state(false);
 let ghost = $state(true);
	let reducedMotion = $state(false);
 function reconcileKeyboard2(){if(!ember)return;const used=new Set(Object.values(ember.keyboard));let fallback=13;
  for(const id of Object.keys(keyboards[1]) as ControllerButton[]){if(used.has(keyboards[1][id])){if(id==='start'&&!used.has('Enter'))keyboards[1][id]='Enter';else{while(used.has(`F${fallback}`))fallback++;keyboards[1][id]=`F${fallback++}`;}}used.add(keyboards[1][id]);}
 }
	return {
  applyEmberInput(value:unknown){ember=emberBindings(value);reconcileKeyboard2();},
  get inputSuspended(){return inputSuspended;},set inputSuspended(value:boolean){inputSuspended=value;},
  get legacy(){return legacy;},set legacy(value:boolean){legacy=Boolean(value);},
  get soundVolume(){return soundVolume;},set soundVolume(value:number){if(Number.isFinite(value))soundVolume=Math.max(0,Math.min(1,value));},
  get keyboards(){return ember?[ember.keyboard,keyboards[1]]:keyboards;},get players(){return ember?players.map((p,i)=>i===0?{...p,keyboard:0 as const,gamepad:ember!.gamepad,bindings:ember!.bindings}:{...p,keyboard:p.keyboard===0?null:p.keyboard}):players;},
  get keyboard(){return ember?.keyboard??keyboards[0];},get gamepad(){return ember?.bindings??players[0].bindings;},
  assignKeyboard(player:number,slot:number|null){players=assignDevice(players,player,'keyboard',slot);},
  assignGamepad(player:number,index:number|null){players=assignDevice(players,player,'gamepad',index);},
  bindKey(control:ControllerButton,chord:string,slot=0){
   if(!keyboards[slot])return false;
   if(slot===1&&Object.values(ember?.keyboard??keyboards[0]).includes(chord))return false;
   const previous=keyboards[slot][control];
   for(let k=0;k<2;k++)for(const id of Object.keys(keyboards[k]) as ControllerButton[])if((slot!==1||k===1)&&(k!==slot||id!==control)&&keyboards[k][id]===chord)keyboards[k][id]=previous;
   keyboards[slot][control]=chord;return true;
  },
  bindPad(control:ControllerButton,tokens:string[],player=0){
   if(!players[player])return;
   const gamepad=players[player].bindings,previous=gamepad[control],signature=[...tokens].sort().join('|');
   const duplicate=Object.entries(gamepad).find(([id,bindings])=>id!==control&&bindings.some(chord=>[...chord].sort().join('|')===signature));
   if(duplicate)gamepad[duplicate[0] as ControllerButton]=previous;gamepad[control]=[[...tokens]];
  },
  resetKeyboard2(){const primary=Object.values(ember?.keyboard??keyboards[0]);const next=defaultKeyboards()[1];let fallback=13;for(const control of Object.keys(next) as ControllerButton[])if(primary.includes(next[control])){while(primary.includes(`F${fallback}`)||Object.values(next).includes(`F${fallback}`))fallback++;next[control]=`F${fallback++}`;}keyboards[1]=next;},
  resetBindings(player=0){const slot=players[player]?.keyboard;if(slot!==null&&slot!==undefined){
   for(const [id,chord] of Object.entries(defaultKeyboards()[slot]))this.bindKey(id as ControllerButton,chord,slot);
  }if(players[player])players[player].bindings=structuredClone(defaultPad);},

		get ghost() { return ghost; }, set ghost(value: boolean) { ghost = value; },
		get reducedMotion() { return reducedMotion; }, set reducedMotion(value: boolean) { reducedMotion = value; },
		load() {
			try {
				const data = JSON.parse(clientStorage()?.getItem('polytris-settings') ?? 'null');
				if(Array.isArray(data?.keyboards)&&data.keyboards.length===2&&data.keyboards.every(validKeyboard))keyboards=data.keyboards;
    else if(validKeyboard(data?.keyboard))keyboards[0]=data.keyboard;
    if(validPlayers(data?.players))players=data.players;
    else if(validPad(data?.gamepad))players[0].bindings=data.gamepad;
    // Resolve collisions in legacy saves and hand-edited profiles deterministically.
    const seen=new Set<string>();for(let slot=0;slot<2;slot++)for(const id of Object.keys(keyboards[slot]) as ControllerButton[]){
     let chord=keyboards[slot][id];if(seen.has(chord)){let n=1;do{chord=`F${n++}`;}while(seen.has(chord)||keyboards.some(keys=>Object.values(keys).includes(chord)));keyboards[slot][id]=chord;}seen.add(chord);
    }
    if(typeof data?.soundVolume==='number'&&Number.isFinite(data.soundVolume))soundVolume=Math.max(0,Math.min(1,data.soundVolume));
    if(typeof data?.legacy==='boolean')legacy=data.legacy;
    if (typeof data?.ghost === 'boolean') ghost = data.ghost;
				if (typeof data?.reducedMotion === 'boolean') reducedMotion = data.reducedMotion;
			} catch { /* Use defaults when storage is unavailable. */ }
		},
		save() {
			try { clientStorage()?.setItem('polytris-settings', JSON.stringify({ legacy, soundVolume, ghost, reducedMotion, keyboards, players, keyboard:keyboards[0], gamepad:players[0].bindings })); }
			catch { /* Keep settings in memory for this session. */ }
		}
	};
}
export type Settings = ReturnType<typeof createSettings>;

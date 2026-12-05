import { clientStorage } from './client-storage.ts';
import { defaultPad, validKeyboard, validPad, type KeyboardBindings } from './control-bindings.ts';
import { defaultKeyboards, defaultPlayers, validPlayers, assignDevice } from './local-controls.ts';
import type { ControllerButton } from './controller-input.ts';
export function createSettings() {
	let keyboards=$state<KeyboardBindings[]>(defaultKeyboards());
 let players=$state(defaultPlayers());
 let soundVolume=$state(1);
 let legacy=$state(false);
 let ghost = $state(true);
	let reducedMotion = $state(false);
	return {
  get legacy(){return legacy;},set legacy(value:boolean){legacy=Boolean(value);},
  get soundVolume(){return soundVolume;},set soundVolume(value:number){if(Number.isFinite(value))soundVolume=Math.max(0,Math.min(1,value));},
  get keyboards(){return keyboards;},get players(){return players;},
  get keyboard(){return keyboards[0];},get gamepad(){return players[0].bindings;},
  assignKeyboard(player:number,slot:number|null){players=assignDevice(players,player,'keyboard',slot);},
  assignGamepad(player:number,index:number|null){players=assignDevice(players,player,'gamepad',index);},
  bindKey(control:ControllerButton,chord:string,slot=0){
   if(!keyboards[slot])return;
   const previous=keyboards[slot][control];
   for(let k=0;k<2;k++)for(const id of Object.keys(keyboards[k]) as ControllerButton[])if((k!==slot||id!==control)&&keyboards[k][id]===chord)keyboards[k][id]=previous;
   keyboards[slot][control]=chord;
  },
  bindPad(control:ControllerButton,tokens:string[],player=0){
   if(!players[player])return;
   const gamepad=players[player].bindings,previous=gamepad[control],signature=[...tokens].sort().join('|');
   const duplicate=Object.entries(gamepad).find(([id,bindings])=>id!==control&&bindings.some(chord=>[...chord].sort().join('|')===signature));
   if(duplicate)gamepad[duplicate[0] as ControllerButton]=previous;gamepad[control]=[[...tokens]];
  },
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

import { defaultKeyboard, defaultPad, validKeyboard, validPad, type KeyboardBindings, type PadBindings } from './control-bindings.ts';
import type { ControllerButton } from './controller-input.ts';
export function createSettings() {
	let keyboard = $state<KeyboardBindings>({...defaultKeyboard});
 let gamepad = $state<PadBindings>(structuredClone(defaultPad));
 let soundVolume=$state(.55);
 let ghost = $state(true);
	let reducedMotion = $state(false);
	return {
  get soundVolume(){return soundVolume;},set soundVolume(value:number){if(Number.isFinite(value))soundVolume=Math.max(0,Math.min(1,value));},
  get keyboard(){return keyboard;},get gamepad(){return gamepad;},
  bindKey(control:ControllerButton,chord:string){const previous=keyboard[control];const duplicate=Object.entries(keyboard).find(([id,key])=>id!==control&&key===chord);if(duplicate)keyboard[duplicate[0] as ControllerButton]=previous;keyboard[control]=chord;},
  bindPad(control:ControllerButton,tokens:string[]){const previous=gamepad[control];const signature=[...tokens].sort().join('|');const duplicate=Object.entries(gamepad).find(([id,bindings])=>id!==control&&bindings.some(chord=>[...chord].sort().join('|')===signature));if(duplicate)gamepad[duplicate[0] as ControllerButton]=previous;gamepad[control]=[[...tokens]];},
  resetBindings(){keyboard={...defaultKeyboard};gamepad=structuredClone(defaultPad);},
		get ghost() { return ghost; }, set ghost(value: boolean) { ghost = value; },
		get reducedMotion() { return reducedMotion; }, set reducedMotion(value: boolean) { reducedMotion = value; },
		load() {
			try {
				const data = JSON.parse(localStorage.getItem('polytris-settings') ?? 'null');
				if(validKeyboard(data?.keyboard))keyboard=data.keyboard;
    if(validPad(data?.gamepad))gamepad=data.gamepad;
    if(typeof data?.soundVolume==='number'&&Number.isFinite(data.soundVolume))soundVolume=Math.max(0,Math.min(1,data.soundVolume));
    if (typeof data?.ghost === 'boolean') ghost = data.ghost;
				if (typeof data?.reducedMotion === 'boolean') reducedMotion = data.reducedMotion;
			} catch { /* Use defaults when storage is unavailable. */ }
		},
		save() {
			try { localStorage.setItem('polytris-settings', JSON.stringify({ soundVolume, ghost, reducedMotion, keyboard, gamepad })); }
			catch { /* Keep settings in memory for this session. */ }
		}
	};
}
export type Settings = ReturnType<typeof createSettings>;

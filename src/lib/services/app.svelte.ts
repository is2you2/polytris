import type { BotLevel } from './bot-planner.ts';
export type Screen = 'home' | 'game' | 'options' | 'leaderboard' | 'setup';
export type Mode = 'single' | 'versus' | 'coop';
export function createApp() {
	let screen = $state<Screen>('home');
	let mode = $state<Mode>('single');
	let playerCount = $state(2);
 let local=$state(false);
 let computer=$state(false);let botLevel=$state<BotLevel>('normal');
	return {
		get local(){return local;},
  startLocal(){mode='versus';computer=false;local=true;screen='game';},
  get computer(){return computer;},get botLevel(){return botLevel;},set botLevel(value:BotLevel){botLevel=value;},
  startComputer(){local=false;mode='versus';computer=true;playerCount=2;screen='game';},
  get screen() { return screen; },
		get mode() { return mode; },
		get playerCount() { return playerCount; },
		set playerCount(value: number) { playerCount = Math.max(2, Math.min(4, Math.round(value))); },
		open(next: Screen) { screen = next; },
		configure(next: Exclude<Mode, 'single'>) { local=false;mode = next; computer=false;screen = 'setup'; },
		start(next: Mode) { local=false;mode = next; computer=false;screen = 'game'; }
	};
}
export type App = ReturnType<typeof createApp>;

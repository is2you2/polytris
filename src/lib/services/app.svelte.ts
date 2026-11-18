export type Screen = 'home' | 'game' | 'options' | 'leaderboard' | 'setup';
export type Mode = 'single' | 'versus' | 'coop';
export function createApp() {
	let screen = $state<Screen>('home');
	let mode = $state<Mode>('single');
	let playerCount = $state(2);
	return {
  get screen() { return screen; },
		get mode() { return mode; },
		get playerCount() { return playerCount; },
		set playerCount(value: number) { playerCount = Math.max(2, Math.min(4, Math.round(value))); },
		open(next: Screen) { screen = next; },
		configure(next: Exclude<Mode, 'single'>) { mode = next;screen = next==='versus'?'game':'setup'; },
		start(next: Mode) { mode = next;screen = 'game'; }
	};
}
export type App = ReturnType<typeof createApp>;

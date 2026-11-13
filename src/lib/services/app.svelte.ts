export type Screen = 'home' | 'game' | 'options';
export type Mode = 'single' | 'versus' | 'coop';
export function createApp() {
	let screen = $state<Screen>('home');
	let mode = $state<Mode>('single');
	return {
		get screen() { return screen; },
		get mode() { return mode; },
		open(next: Screen) { screen = next; },
		start(next: Mode) { mode = next; screen = 'game'; }
	};
}
export type App = ReturnType<typeof createApp>;

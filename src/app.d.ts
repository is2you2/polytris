// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	interface Window {
  polytrisDesktop?: { storage:Pick<Storage,'getItem'|'setItem'>;quit:()=>void;systemLanguages:readonly string[] };
		polytris?: { leaderboard?: import('./lib/services/leaderboard').SteamLeaderboardBridge };
	}
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};

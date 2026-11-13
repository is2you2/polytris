export function createSettings() {
	let ghost = $state(true);
	let reducedMotion = $state(false);
	return {
		get ghost() { return ghost; }, set ghost(value: boolean) { ghost = value; },
		get reducedMotion() { return reducedMotion; }, set reducedMotion(value: boolean) { reducedMotion = value; },
		load() {
			try {
				const data = JSON.parse(localStorage.getItem('polytris-settings') ?? 'null');
				if (typeof data?.ghost === 'boolean') ghost = data.ghost;
				if (typeof data?.reducedMotion === 'boolean') reducedMotion = data.reducedMotion;
			} catch { /* Use defaults when storage is unavailable. */ }
		},
		save() {
			try { localStorage.setItem('polytris-settings', JSON.stringify({ ghost, reducedMotion })); }
			catch { /* Keep settings in memory for this session. */ }
		}
	};
}
export type Settings = ReturnType<typeof createSettings>;

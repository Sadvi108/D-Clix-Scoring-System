// Maintenance mode (portal Dec 2026): when the server answers MAINTENANCE, every screen is covered by
// the organiser's message and the sign-in is kept. While it lasts, GET /meta is asked every 10 s;
// when maintenance is over the cover goes away and the app carries on (poll, queued scores).
import { createStore } from './store';

export interface MaintenanceState { on: boolean; note: string | null }

export function createMaintenance(o: {
  meta: () => Promise<{ maintenance: boolean; maintenanceNote?: string | null }>;
  every: (fn: () => void, ms: number) => unknown;
  stop: (handle: unknown) => void;
  onOver: () => void;
}) {
  const store = createStore<MaintenanceState>({ on: false, note: null });
  let timer: unknown = null;

  async function ask() {
    try {
      const m = await o.meta();
      if (m.maintenance) { store.set({ on: true, note: m.maintenanceNote ?? store.get().note }); return; }
      if (store.get().on) {
        store.set({ on: false, note: null });
        if (timer != null) { o.stop(timer); timer = null; }
        o.onOver();
      }
    } catch { /* no answer: keep the current state and ask again */ }
  }

  function enter(note?: string | null) {
    store.set({ on: true, note: note ?? store.get().note });
    if (timer == null) timer = o.every(() => { void ask(); }, 10000);
  }

  return {
    store,
    enter,
    /** At start-up: is the server in maintenance already? */
    async check() {
      await ask();
      if (store.get().on && timer == null) timer = o.every(() => { void ask(); }, 10000);
    },
  };
}

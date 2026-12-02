// The ring state came back without a ring (or RING_NOT_CHOSEN): a new competition day began or the
// seat was released (portal Dec 2026). After reading the profile again, either the server still has
// this official on a ring (carry on) or they choose a ring, told why. Pure, tested without React.
import type { Profile } from '../api/types';

export type LostRing = { kind: 'resume' } | { kind: 'choose'; message: string };

export function lostRing(prevDate: string | null | undefined, p: Profile): LostRing {
  const onRing = !!p.ring && (p.role !== 'JUDGE' || p.seat != null);
  if (onRing) return { kind: 'resume' };
  if (prevDate && p.date && prevDate !== p.date) return { kind: 'choose', message: `New competition day (${p.date}). Choose your ring.` };
  return { kind: 'choose', message: 'Your seat was freed. Choose a ring.' };
}

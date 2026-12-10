// How a screen model looks up a server text: key, English fallback, optional {name} values.
export type TextFn = (key: string, fallback: string, params?: Record<string, string | number>) => string;

/** English only: the fallback with its {name} values filled in (used when no server texts are passed). */
export const fill: TextFn = (_key, fallback, params) => {
  let s = fallback;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
};

const CORNER_EN: Record<string, string> = { BLUE: 'Chung', RED: 'Hong', SOLO: 'Athlete' };
/** The corner's name as the server words it: Chung, Hong, Athlete. */
export const cornerName = (t: TextFn, corner: string | null | undefined): string => (corner ? t(`corner_${corner}`, CORNER_EN[corner] ?? corner) : '');

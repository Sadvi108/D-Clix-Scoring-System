// The text of a failed call: the server's own message, or the server text for "no connection".
import { ApiError } from '../api/client';
import { fill, type TextFn } from './textFn';

export function errorText(e: unknown, t: TextFn = fill): string {
  if (e instanceof ApiError && e.code === 'OFFLINE') return t('err_NETWORK', 'No connection. Try again when you are online.');
  return e instanceof Error ? e.message : String(e);
}

import type { ErrorDetail, SendDetail } from './options';
import type { Progress } from './send';

export { enhance } from './enhance';
export type { Handle } from './enhance';
export { enhanceAll } from './enhance-all';
export { MAX_FILE_BYTES, MAX_FILES } from './files';
export type { Messages } from './messages';
export type { ErrorDetail, FormState, Options, SendDetail } from './options';
export type { Progress } from './send';

declare global {
  interface HTMLElementEventMap {
    'midfielder:submit': CustomEvent<SendDetail>;
    'midfielder:progress': CustomEvent<Progress>;
    'midfielder:success': CustomEvent<Record<string, never>>;
    'midfielder:error': CustomEvent<ErrorDetail>;
  }
}

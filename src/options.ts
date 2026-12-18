import type { Messages } from './messages';
import type { Progress } from './send';

export interface SendDetail {
  /** What will be sent. Change it to send something else. */
  data: FormData;
}

export interface ErrorDetail {
  /** What went wrong: `invalid`, `rate_limited`, `network`... */
  code: string;
  /** The HTTP status, or 0 when nothing was sent or answered. */
  status: number;
  /** The message for each field that needs fixing, by field name. */
  errors: Record<string, string>;
  /** The message for the whole form. */
  message: string;
}

export interface Options {
  /** Shown once the form was sent. */
  successMessage?: string;
  /** A page to go to once the form was sent, instead of showing a message. */
  redirect?: string;
  /** Whether to empty the form once it was sent. Default `true`. */
  reset?: boolean;
  /** Replaces any of the messages a sender can see. */
  messages?: Partial<Messages>;
  /**
   * Adds a Cloudflare Turnstile widget with this site key before the submit
   * button. Not needed when the form has a `.cf-turnstile` element.
   */
  turnstileSiteKey?: string;
  /**
   * Whether to write messages into the page. Set it to `false` to show the
   * handle's `state` yourself. Default `true`.
   */
  render?: boolean;

  // Each gets the DOM event of the same moment; `preventDefault()` on it
  // skips what would happen next.

  /** `midfielder:submit`: about to send. Cancel it to not send. */
  onSend?(event: CustomEvent<SendDetail>): void;
  /** `midfielder:progress`: more of the files was uploaded. */
  onProgress?(event: CustomEvent<Progress>): void;
  /** `midfielder:success`: sent. Cancel it to skip the message, reset and redirect. */
  onSuccess?(event: CustomEvent<Record<string, never>>): void;
  /** `midfielder:error`: not sent. Cancel it to skip the messages. */
  onError?(event: CustomEvent<ErrorDetail>): void;
}

export interface FormState {
  status: 'idle' | 'submitting' | 'success' | 'error';
  /** The message for the whole form, after it was sent or refused. */
  message: string;
  /** The message for each field that needs fixing, by field name. */
  errors: Record<string, string>;
  /** Percent uploaded while files are being sent, or null. */
  progress: number | null;
}

export const idle: FormState = { status: 'idle', message: '', errors: {}, progress: null };

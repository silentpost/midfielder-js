export interface Messages {
  /** The form was sent. */
  success: string;
  /** Some answers failed the form's validation rules, or a file limit. */
  invalid: string;
  /** Cloudflare Turnstile's check is missing or failed. */
  captcha_failed: string;
  /** Too many posts from one address in a short time. */
  rate_limited: string;
  /** The form is paused or archived. */
  closed: string;
  /** The form can't take more responses. */
  limit_reached: string;
  /** The form's allowed websites or countries refuse the post. */
  not_accepted: string;
  /** The answers are too long to store. */
  too_large: string;
  /** No form has this endpoint. */
  not_found: string;
  /** There was no answer: offline, blocked, or the server is down. */
  network: string;
  /** Anything else. */
  server: string;
}

export const defaults: Messages = {
  success: 'Thanks! Your response was sent.',
  invalid: 'Some answers need fixing.',
  captcha_failed: "We couldn't check that you're human. Wait for the check to finish and send again.",
  rate_limited: 'We got several responses from you in a short time. Send this one again in a minute.',
  closed: "This form isn't taking responses.",
  limit_reached: "This form isn't taking responses.",
  not_accepted: "We couldn't accept this submission. Your answers were not saved.",
  too_large: 'Your answers are too long to send. Shorten them and try again.',
  not_found: "We couldn't find this form. Your answers were not saved.",
  network: "We couldn't send your answers. Check your connection and try again.",
  server: "Something went wrong and your answers weren't saved. Try again in a moment.",
};

/** The message for an answer's `code`; codes we don't know read as `server`. */
export function messageFor(code: string, custom: Partial<Messages> = {}): string {
  const key = (Object.hasOwn(defaults, code) ? code : 'server') as keyof Messages;
  return custom[key] ?? defaults[key];
}

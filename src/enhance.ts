import { FieldErrors, fieldsOf, focusFirst } from './fields';
import { checkFiles, filesIn } from './files';
import { endpoint, reset } from './form';
import { messageFor } from './messages';
import { idle, type ErrorDetail, type FormState, type Options } from './options';
import { hideProgress, showProgress } from './progress';
import { send, type Progress } from './send';
import { Status } from './status';
import { setUpTurnstile, type Widget } from './turnstile';

export interface Handle {
  readonly form: HTMLFormElement;
  readonly state: FormState;
  /** Calls `listener` whenever the state changes. Returns a function that stops it. */
  subscribe(listener: (state: FormState) => void): () => void;
  /** Replaces the options the form was enhanced with. */
  setOptions(options: Options): void;
  /** Gives the form back to the browser and stops a request on its way. */
  destroy(): void;
}

// Kept on the form, so a page with two copies of this library, such as the
// script build and a bundle, still enhances it once.
const HANDLE = Symbol.for('midfielder');
type Enhanced = HTMLFormElement & { [HANDLE]?: Handle };

/**
 * Makes `form` submit without a page reload. Enhancing a form again
 * returns the same handle, with the new options if there are any.
 */
export function enhance(form: HTMLFormElement, initial?: Options): Handle {
  const existing = (form as Enhanced)[HANDLE];
  if (existing) {
    if (initial) existing.setOptions(initial);
    return existing;
  }

  let options = initial ?? {};
  let state = idle;
  let sending: AbortController | null = null;
  const listeners = new Set<(state: FormState) => void>();
  // Set once the form is on its way to another page.
  let leaving = false;
  let status: Status | null = null;
  let fieldErrors: FieldErrors | null = null;
  let turnstile: Widget | null = null;

  const siteKey = () =>
    options.turnstileSiteKey ?? form.getAttribute('data-midfielder-turnstile') ?? undefined;

  function showMessages() {
    status = new Status(form);
    fieldErrors = new FieldErrors(form);
  }

  function hideMessages() {
    fieldErrors?.clear();
    status?.remove();
    fieldErrors = status = null;
  }

  function update(next: FormState) {
    state = next;
    form.setAttribute('data-midfielder-state', next.status);
    for (const listener of listeners) listener(next);
  }

  async function onSubmit(event: SubmitEvent) {
    const submitter = event.submitter;
    if (event.defaultPrevented || submitter?.hasAttribute('formaction')) return;
    const url = endpoint(form);
    event.preventDefault();
    if (sending || leaving) return;

    const data = new FormData(form, submitter);
    if (!dispatch('submit', { data }, options.onSend)) return;

    status?.show('');
    fieldErrors?.clear();

    const files = filesIn(data);
    const fileErrors = checkFiles(files);
    if (Object.keys(fileErrors).length > 0)
      return fail({ code: 'invalid', status: 0, errors: fileErrors });

    const controller = (sending = new AbortController());
    form.setAttribute('aria-busy', 'true');
    update({ ...idle, status: 'submitting' });

    const answer = await send(url.href, data, {
      signal: controller.signal,
      onProgress: files.length > 0 ? onProgress : undefined,
    });
    if (controller.signal.aborted) return;

    sending = null;
    form.removeAttribute('aria-busy');
    hideProgress(form);
    turnstile?.answered(answer.ok ? 'ok' : answer.code);

    if (answer.ok) succeed();
    else fail(answer);
  }

  function onProgress(progress: Progress) {
    showProgress(form, progress.percent);
    update({ ...state, progress: progress.percent });
    dispatch('progress', progress, options.onProgress);
  }

  function succeed() {
    const message =
      options.successMessage ??
      form.getAttribute('data-midfielder-success') ??
      messageFor('success', options.messages);
    update({ ...idle, status: 'success', message });
    if (!dispatch('success', {}, options.onSuccess)) return;

    if (options.reset !== false) reset(form);
    const redirect = options.redirect ?? form.getAttribute('data-midfielder-redirect');
    if (redirect) goTo(redirect);
    else status?.show(message);
  }

  // Until the next page is there, another submit would send a duplicate.
  // `pageshow` is for coming back to this page with the browser's button.
  function goTo(redirect: string) {
    leaving = withoutHash(new URL(redirect, document.baseURI).href) !== withoutHash(location.href);
    if (leaving) window.addEventListener('pageshow', () => (leaving = false), { once: true });
    location.assign(redirect);
  }

  function fail({ code, status: httpStatus, errors }: Omit<ErrorDetail, 'message'>) {
    const message = messageFor(code, options.messages);
    update({ ...idle, status: 'error', message, errors });
    if (!dispatch('error', { code, status: httpStatus, errors, message }, options.onError)) return;

    const unplaced = fieldErrors?.show(errors) ?? [];
    status?.show([message, ...unplaced].join(' '));
    focusFirst(form, errors);
  }

  // A message goes away once its answer changes.
  function onInput(event: Event) {
    const fixed = Object.keys(state.errors).filter((name) =>
      fieldsOf(form, name).some((field) => field === event.target),
    );
    if (fixed.length === 0) return;

    const errors = { ...state.errors };
    for (const name of fixed) {
      delete errors[name];
      fieldErrors?.clear(name);
    }
    update({ ...state, errors });
  }

  /** Returns whether the page let what comes next go ahead. */
  function dispatch<T>(
    name: string,
    detail: T,
    callback: ((event: CustomEvent<T>) => void) | undefined,
  ): boolean {
    const event = new CustomEvent(`midfielder:${name}`, {
      bubbles: true,
      cancelable: true,
      detail,
    });
    form.dispatchEvent(event);
    callback?.(event);
    return !event.defaultPrevented;
  }

  const handle: Handle = {
    form,
    get state() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setOptions(next) {
      const before = { render: options.render !== false, siteKey: siteKey() };
      options = next;

      const render = options.render !== false;
      if (render && !before.render) showMessages();
      if (!render && before.render) hideMessages();
      if (siteKey() !== before.siteKey) {
        turnstile?.remove();
        turnstile = setUpTurnstile(form, siteKey());
      }
    },
    destroy() {
      sending?.abort();
      listeners.clear();
      form.removeEventListener('submit', onSubmit);
      form.removeEventListener('input', onInput);
      if (sending) hideProgress(form);
      form.removeAttribute('aria-busy');
      form.removeAttribute('data-midfielder-state');
      hideMessages();
      turnstile?.remove();
      delete (form as Enhanced)[HANDLE];
    },
  };

  if (options.render !== false) showMessages();
  turnstile = setUpTurnstile(form, siteKey());
  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', onInput);
  (form as Enhanced)[HANDLE] = handle;
  return handle;
}

const withoutHash = (url: string) => url.split('#')[0];

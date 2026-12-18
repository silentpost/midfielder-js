import { property } from './form';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

let ids = 0;

/** The messages shown next to a form's fields. */
export class FieldErrors {
  /** How to take each message away, by field name. */
  private shown = new Map<string, () => void>();

  constructor(private form: HTMLFormElement) {}

  /**
   * Shows each message next to the field it's about. Returns the messages
   * whose field isn't on the page or is hidden.
   */
  show(errors: Record<string, string>): string[] {
    const unplaced: string[] = [];

    for (const [name, message] of Object.entries(errors)) {
      const controls = fieldsOf(this.form, name);
      if (controls.length === 0) unplaced.push(message);
      else this.shown.set(name, showError(this.form, name, controls, message));
    }
    return unplaced;
  }

  /** Takes away the message about one field, or all of them. */
  clear(name?: string) {
    for (const [field, remove] of this.shown) {
      if (name !== undefined && field !== name) continue;
      remove();
      this.shown.delete(field);
    }
  }
}

/** Moves to the first field on the page that `errors` names. */
export function focusFirst(form: HTMLFormElement, errors: Record<string, string>) {
  const invalid = new Set(Object.keys(errors).flatMap((name) => fieldsOf(form, name)));
  controlsOf(form)
    .find((control) => invalid.has(control))
    ?.focus();
}

function controlsOf(form: HTMLFormElement): Control[] {
  return Array.from(property(form, 'elements')).filter(
    (element): element is Control =>
      element.matches('input, select, textarea') && (element as Control).type !== 'hidden',
  );
}

// Midfielder names a list or nested field by its first part ("tags" for
// "tags[]", "address" for "address[street]"), and a file by its full name.
export function fieldsOf(form: HTMLFormElement, name: string): Control[] {
  const controls = controlsOf(form);
  const exact = controls.filter((control) => control.name === name);
  return exact.length > 0 ? exact : controls.filter((control) => control.name.startsWith(`${name}[`));
}

function showError(
  form: HTMLFormElement,
  name: string,
  controls: Control[],
  message: string,
): () => void {
  const own = form.querySelector<HTMLElement>(`[data-midfielder-error="${CSS.escape(name)}"]`);
  const element = own ?? document.createElement('p');
  const hadId = element.id !== '';

  element.id ||= `midfielder-error-${++ids}`;
  element.classList.add('midfielder-error');
  element.textContent = message;

  if (!own) {
    element.dataset.midfielderError = name;
    const last = controls[controls.length - 1]!;
    // Inside the label, the message would become part of the field's name.
    (last.closest('label') ?? last).after(element);
  }

  const restore = controls.map((control) => {
    const invalid = setAttribute(control, 'aria-invalid', 'true');
    const described = control.getAttribute('aria-describedby');
    const describedBy = setAttribute(
      control,
      'aria-describedby',
      described ? `${described} ${element.id}` : element.id,
    );
    return () => {
      invalid();
      describedBy();
    };
  });

  return () => {
    for (const undo of restore) undo();
    if (!own) return element.remove();
    element.textContent = '';
    element.classList.remove('midfielder-error');
    if (!hadId) element.removeAttribute('id');
  };
}

/** Sets an attribute and returns a function that puts the old value back. */
function setAttribute(element: Element, name: string, value: string): () => void {
  const before = element.getAttribute(name);
  element.setAttribute(name, value);
  return () => {
    if (before === null) element.removeAttribute(name);
    else element.setAttribute(name, before);
  };
}

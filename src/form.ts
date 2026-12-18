// A form's own properties give way to its fields: with a field named
// "style", `form.style` is that field. These read past the fields.

export function property<K extends 'elements' | 'style'>(
  form: HTMLFormElement,
  name: K,
): HTMLFormElement[K] {
  return Reflect.get(HTMLFormElement.prototype, name, form);
}

export function reset(form: HTMLFormElement) {
  HTMLFormElement.prototype.reset.call(form);
}

/** Where `form` posts to. Throws when its action isn't a URL. */
export function endpoint(form: HTMLFormElement): URL {
  return new URL(form.getAttribute('action') ?? '', document.baseURI);
}

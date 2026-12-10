// A new source scene invalidates every outstanding DOM node from the old scene.
export class TextSession {
  #bridge;
  #fields = new Map();
  #generation = 0;
  #initialized = false;

  constructor(bridge) {
    this.#bridge = bridge;
  }

  poll() {
    const current = this.#bridge.snapshot();
    if (!Array.isArray(current)) return null;
    if (this.#initialized && current.length === this.#fields.size && current.every(field => {
      const prior = this.#fields.get(field.id)?.displayed;
      return sameField(prior, field);
    })) return null;

    const previous = this.#fields;
    this.#fields = new Map();
    this.#initialized = true;
    this.#generation++;
    for (const field of current) {
      const prior = previous.get(field.id);
      if (sameField(prior?.displayed, field)) {
        if (!sameField(prior.original, field)) {
          this.#write(field, prior.original);
        }
        this.#fields.set(field.id, {
          original: prior.original,
          displayed: this.#read(field.id) ?? field
        });
      } else {
        this.#fields.set(field.id, { original: field, displayed: field });
      }
    }
    return {
      generation: this.#generation,
      fields: [...this.#fields.values()].map(value => value.original)
    };
  }

  apply(generation, id, replacement) {
    if (generation !== this.#generation) return false;
    const field = this.#fields.get(id);
    if (!field || sameField(field.displayed, replacement)) return false;
    const current = this.#bridge.snapshot();
    if (!Array.isArray(current) || current.length !== this.#fields.size || !current.every(candidate =>
      sameField(this.#fields.get(candidate.id)?.displayed, candidate)
    )) return false;
    if (!this.#write(field.displayed, replacement)) return false;
    const displayed = this.#read(id);
    if (!displayed) return false;
    field.displayed = displayed;
    return true;
  }

  #read(id) {
    return this.#bridge.snapshot()?.find(field => field.id === id);
  }

  #write(expected, replacement) {
    return this.#bridge.write({
      id: expected.id,
      expected: expected.text,
      expected_html: expected.html ?? null,
      replacement: replacement.text,
      replacement_html: replacement.html ?? null,
      device_font: replacement.device_font ?? false
    });
  }
}

function sameField(first, second) {
  return first != null && second != null && first.id === second.id && first.kind === second.kind
    && first.text === second.text && (first.html ?? null) === (second.html ?? null)
    && Boolean(first.device_font) === Boolean(second.device_font);
}

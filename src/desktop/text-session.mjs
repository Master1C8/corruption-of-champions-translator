// A new source scene invalidates every outstanding DOM node from the old scene.
export class TextSession {
  #bridge;
  #fields = new Map();
  #generation = 0;
  #initialized = false;

  constructor(bridge) {
    this.#bridge = bridge;
  }

  poll(fields = this.#bridge.snapshot()) {
    if (!Array.isArray(fields)) return null;
    if (this.#initialized && fields.length === this.#fields.size && fields.every(field => {
      const prior = this.#fields.get(field.id)?.displayed;
      return sameField(prior, field);
    })) return null;

    const sceneChanged = !this.#initialized || !this.#matchesScene(fields);
    const previous = this.#fields;
    this.#fields = new Map();
    this.#initialized = true;
    if (sceneChanged) this.#generation++;
    for (const field of fields) {
      const prior = previous.get(field.id);
      if (sameField(prior?.displayed, field)) {
        if (sceneChanged && !sameField(prior.original, field)) {
          this.#write(field, prior.original);
          prior.displayed = this.#read(field.id) ?? field;
        }
        this.#fields.set(field.id, prior);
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
    const field = this.#fields.get(id);
    if (!field || sameField(field.displayed, replacement)) return false;
    const current = this.currentField(generation, id);
    if (!current || !this.#write(current, replacement)) return false;
    const displayed = this.#read(id);
    if (!displayed) return false;
    field.displayed = displayed;
    return true;
  }

  currentField(generation, id) {
    if (generation !== this.#generation) return null;
    const fields = this.#bridge.snapshot();
    if (!Array.isArray(fields) || !this.#matchesScene(fields)) return null;
    const current = fields.find(candidate => candidate.id === id);
    return sameField(this.#fields.get(id)?.displayed, current) ? current : null;
  }

  #matchesScene(fields) {
    // Hover tooltips have their own source lifecycle and can change within the same scene.
    const current = fields.filter(field => field.kind !== "tooltip");
    const previousCount = [...this.#fields.values()].filter(field => field.displayed.kind !== "tooltip").length;
    return current.length === previousCount
      && current.every(field => sameField(this.#fields.get(field.id)?.displayed, field));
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

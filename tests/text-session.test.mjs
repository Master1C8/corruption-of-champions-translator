import { test } from "node:test";
import assert from "node:assert/strict";
import { TextSession } from "../src/desktop/text-session.mjs";

function setup() {
  let fields = [
    { id: "1", kind: "story", text: "First scene", html: "<b>First scene</b>" },
    { id: "2", kind: "control", text: "Continue" }
  ];
  return {
    session: new TextSession({
      snapshot: () => structuredClone(fields),
      write: update => {
        const field = fields.find(item => item.id === update.id);
        if (!field || field.text !== update.expected || (field.html ?? null) !== update.expected_html) {
          return false;
        }
        field.text = update.replacement;
        field.html = update.replacement_html;
        return true;
      }
    }),
    fields: () => fields,
    hover: text => {
      fields = fields.filter(field => field.kind !== "tooltip");
      if (text) fields.push({ id: "3", kind: "tooltip", text });
    },
    advance: () => { fields[0] = { ...fields[0], text: "Second scene", html: "<b>Second scene</b>" }; }
  };
}

test("applies a translated control and restores its original", () => {
  const { session, fields } = setup();
  const { generation, fields: [, original] } = session.poll();
  assert.equal(session.apply(generation, original.id, { ...original, text: "Далее" }), true);
  assert.equal(fields()[1].text, "Далее");
  assert.equal(session.poll(), null);
  assert.equal(session.apply(generation, original.id, original), true);
  assert.equal(fields()[1].text, "Continue");
});

test("rejects an old control translation even if the control survived a scene change", () => {
  const { session, fields, advance } = setup();
  const initial = session.poll();
  const original = initial.fields[1];
  advance();
  assert.equal(session.apply(initial.generation, original.id, { ...original, text: "Далее" }), false);
  assert.equal(fields()[1].text, "Continue");
  const updated = session.poll();
  assert.equal(session.apply(initial.generation, original.id, { ...original, text: "Далее" }), false);
  assert.equal(session.apply(updated.generation, original.id, { ...original, text: "Далее" }), true);
});

test("restores a surviving translated field while replacing scene sources", () => {
  const { session, fields, advance } = setup();
  const initial = session.poll();
  const original = initial.fields[1];
  assert.equal(session.apply(initial.generation, original.id, { ...original, text: "Далее" }), true);
  advance();
  const updated = session.poll();
  assert.equal(updated.fields[0].text, "Second scene");
  assert.equal(fields()[1].text, "Continue");
  assert.equal(updated.fields[1].text, "Continue");
});

test("hover changes preserve translated controls and invalidate only stale tooltip text", () => {
  const { session, fields, hover } = setup();
  const initial = session.poll();
  const button = initial.fields[1];
  hover("First hint");
  assert.equal(session.apply(initial.generation, button.id, { ...button, text: "Далее" }), true);
  const withTooltip = session.poll();
  assert.equal(withTooltip.generation, initial.generation);
  assert.equal(withTooltip.fields[1], button);
  assert.equal(fields()[1].text, "Далее");

  const firstHint = withTooltip.fields[2];
  hover("Second hint");
  assert.equal(session.apply(withTooltip.generation, firstHint.id, { ...firstHint, text: "Подсказка" }), false);
  assert.equal(fields()[2].text, "Second hint");
  const secondHint = session.poll().fields[2];
  assert.equal(session.apply(withTooltip.generation, secondHint.id, { ...secondHint, text: "Другая подсказка" }), true);

  hover();
  const withoutTooltip = session.poll();
  assert.equal(withoutTooltip.generation, initial.generation);
  assert.equal(withoutTooltip.fields[1], button);
  assert.equal(fields()[1].text, "Далее");
  assert.equal(session.apply(initial.generation, button.id, button), true);
  assert.equal(fields()[1].text, "Continue");
});

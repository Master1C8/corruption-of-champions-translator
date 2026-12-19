import test from "node:test";
import assert from "node:assert/strict";
import { contactWindowHandler } from "../src/desktop/contacts.cjs";

test("only exact panel links reach the system browser, never a new game window", () => {
  const opened = [];
  const handler = contactWindowHandler(async url => opened.push(url));
  const allowed = ["https://vnrevival.fun/", "https://t.me/VnRevival", "mailto:master1c8@proton.me"];
  for (const url of [...allowed, "https://vnrevival.fun/?next=elsewhere", "https://t.me/other",
    "https://vnrevival.fun.example/", "file:///tmp/ignored", "javascript:void(0)"]) {
    assert.deepEqual(handler({url}), {action: "deny"});
  }
  assert.deepEqual(opened, allowed);
});

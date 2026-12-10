import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import helper from "../src/desktop/local-service.cjs";

test("the helper listens on authenticated loopback and refuses Astra before provider access", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "coc1-service-test-"));
  const service = await helper.startLocalService(directory);
  try {
    assert.ok(service);
    const { baseURL, token } = service.info;
    assert.match(baseURL, /^http:\/\/127\.0\.0\.1:\d+$/);
    const headers = { "X-VNRevival-Token": token, "Content-Type": "application/json" };
    assert.equal((await fetch(baseURL + "/v1/health")).status, 401);
    assert.equal((await fetch(baseURL + "/v1/health", { headers })).status, 200);
    const response = await fetch(baseURL + "/v1/openai-compatible/translate", {
      method: "POST",
      headers,
      body: JSON.stringify({ model: "openai/GPT-6-ASTRA", target: "ru", text: "Synthetic.",
        preset: "custom", baseURL: "http://127.0.0.1:1" })
    });
    assert.equal(response.status, 400);
    const result = await response.json();
    assert.ok(JSON.stringify(result).includes("model_not_allowed"));
  } finally {
    service?.stop();
    await rm(directory, { recursive: true, force: true });
  }
});

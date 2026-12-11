import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import movie from "../src/desktop/movie.cjs";

function swf(text) {
  const bytes = Buffer.concat([Buffer.from("FWS\x0a\0\0\0\0"), Buffer.from(text)]);
  bytes.writeUInt32LE(bytes.length, 4);
  return bytes;
}

test("accepts changing SWF bytes from the official endpoint and rejects invalid downloads", async () => {
  const first = swf("first");
  const second = swf("second version");
  const download = payload => movie.fetchGame(1000, async (url, options) => {
    assert.equal(url, "https://www.fenoxo.com/play/latest_coc.php");
    assert.equal(options.headers["Accept-Encoding"], "identity");
    assert.equal(options.redirect, "error");
    return new Response(payload);
  });
  assert.deepEqual(await download(first), first);
  assert.deepEqual(await download(second), second);
  await assert.rejects(download("<html>error</html>"), /complete, supported Flash file/);
  await assert.rejects(download(second.subarray(0, -1)), /complete, supported Flash file/);
  const oversized = swf("declared output exceeds the limit");
  oversized.writeUInt32LE(70 * 1024 * 1024, 4);
  await assert.rejects(download(oversized), /complete, supported Flash file/);
});

test("promotes an update only after readiness and preserves the last working SWF", async t => {
  const directory = await mkdtemp(join(tmpdir(), "coc1-movie-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const first = swf("first");
  const next = swf("next");
  let response = first;
  let downloadCount = 0;
  const download = async () => {
    downloadCount += 1;
    if (response instanceof Error) throw response;
    return response;
  };
  const cache = new movie.MovieCache(directory, download);

  const initial = await cache.open();
  await assert.rejects(readFile(cache.working), { code: "ENOENT" });
  assert.equal(await cache.confirm("wrong-token"), false);
  assert.equal(await cache.confirm(initial.token), true);

  response = next;
  const candidate = await cache.open();
  assert.deepEqual(candidate.bytes, next);
  assert.equal(candidate.canRollBack, true);
  assert.deepEqual(await cache.readWorking(), first);
  assert.deepEqual((await cache.open({ fallback: true })).bytes, first);
  assert.equal(downloadCount, 2, "rollback must not fetch again");
  assert.equal(await cache.confirm(candidate.token), false, "the rejected attempt cannot overwrite working bytes");

  const accepted = await cache.open();
  assert.equal(await cache.confirm(accepted.token), true);
  const restarted = new movie.MovieCache(directory, download);
  assert.deepEqual(await restarted.open(), { bytes: next });
  response = new Error("Network unavailable");
  assert.deepEqual(await restarted.open(), { bytes: next });
  response = Buffer.from("invalid server response");
  assert.deepEqual(await restarted.open(), { bytes: next });
});

test("a failed final rename cleans staging data", async t => {
  const directory = await mkdtemp(join(tmpdir(), "coc1-movie-write-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const cache = new movie.MovieCache(directory, async () => swf("candidate"));
  const candidate = await cache.open();
  await mkdir(cache.working, { recursive: true });
  await assert.rejects(cache.confirm(candidate.token), { code: "EISDIR" });
  assert.deepEqual(await readdir(cache.directory), ["working.swf-record"]);
});

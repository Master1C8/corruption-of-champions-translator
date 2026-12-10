const { createHash } = require("node:crypto");

const game = Object.freeze({
  url: "https://www.fenoxo.com/play/latest_coc.php",
  size: 8453940,
  sha256: "7f020888c4f566bb1ad7db7a6ee183ab7fc379261e430bc48a7f096b62b17879"
});

async function fetchGame(fetchMovie = fetch, expected = game) {
  const response = await fetchMovie(expected.url, {
    redirect: "error",
    signal: AbortSignal.timeout(90000)
  });
  if (!response.ok || !response.body) throw new Error("Fenoxo could not serve the game.");
  const reader = response.body.getReader();
  const chunks = [];
  const hash = createHash("sha256");
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > expected.size) throw new Error("The online game version changed.");
      chunks.push(value);
      hash.update(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (length !== expected.size || hash.digest("hex") !== expected.sha256) {
    throw new Error("The online game version changed.");
  }
  return Buffer.concat(chunks, length);
}

module.exports = { fetchGame };

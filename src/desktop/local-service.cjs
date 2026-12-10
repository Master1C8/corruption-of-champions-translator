const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const path = require("node:path");

function startLocalService(dataDirectory, resources = null) {
  const token = randomBytes(24).toString("hex");
  const windows = process.platform === "win32";
  let executable = windows ? "python" : "python3";
  let arguments_ = ["-B", path.join(__dirname, "service.py"), dataDirectory];
  if (resources) {
    executable = windows ? path.join(resources, "python", "python.exe")
      : path.join(resources, "coc1-service");
    if (!windows) arguments_ = [dataDirectory];
  }
  const child = spawn(executable, arguments_, { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  child.stdin.on("error", () => {});
  child.stdin.write(token + "\n");
  return new Promise(resolve => {
    function stop() { child.stdin.end(); }
    function fail() {
      clearTimeout(timer);
      stop();
      resolve(null);
    }
    const timer = setTimeout(fail, 5000);
    child.once("error", fail);
    child.once("exit", fail);
    let pending = "";
    child.stdout.on("data", chunk => {
      pending += chunk.toString("ascii");
      if (pending.length > 12) return fail();
      if (!pending.includes("\n")) return;
      clearTimeout(timer);
      const port = Number(pending.trim());
      if (!Number.isInteger(port) || port < 1 || port > 65535) return fail();
      child.stdout.removeAllListeners("data");
      resolve({ info: { baseURL: `http://127.0.0.1:${port}`, token }, stop });
    });
  });
}

module.exports = { startLocalService };

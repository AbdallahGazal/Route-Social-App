// Pre-flight: is Redis up, is the dev server already on :3000, is localstack up?
import net from "node:net";

function checkTcp(host, port) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port });
    s.setTimeout(1500);
    s.on("connect", () => {
      s.destroy();
      resolve(true);
    });
    s.on("error", () => resolve(false));
    s.on("timeout", () => {
      s.destroy();
      resolve(false);
    });
  });
}

const redis = await checkTcp("127.0.0.1", 6379);

let server = "down";
try {
  const r = await fetch("http://127.0.0.1:3000/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  server = `up (POST / -> ${r.status} ${await r.text()})`;
} catch {
  /* down */
}

const lsTargets = ["localhost.floci.io", "127.0.0.1"];
const localstack = {};
for (const host of lsTargets) {
  localstack[host] = (await checkTcp(host, 4566)) ? "up" : "down";
}

console.log(
  JSON.stringify(
    { node: process.version, redis: redis ? "up" : "down", server, localstack },
    null,
    2,
  ),
);

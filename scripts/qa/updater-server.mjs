import { createServer } from "node:http";
import { NEW_VERSION, UPDATER_PORT } from "./updater-config.mjs";

const PLATFORMS = { win32: "windows", darwin: "darwin", linux: "linux" };
const ARCHITECTURES = { x64: "x86_64", arm64: "aarch64" };

export async function startUpdateServer({ bytes, signature }, { cutAfter = null, until = Promise.resolve() } = {}) {
  let downloads = 0;
  const server = createServer(async (request, response) => {
    if (request.url === "/latest.json") {
      const platform = `${PLATFORMS[process.platform]}-${ARCHITECTURES[process.arch]}`;
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ version: NEW_VERSION, notes: "Test", platforms: { [platform]: { signature, url: `http://127.0.0.1:${UPDATER_PORT}/package` } } }));
      return;
    }
    await until;
    response.setHeader("Content-Length", bytes.length);
    if (cutAfter === null) response.end(bytes);
    else response.write(bytes.subarray(0, cutAfter), () => request.socket.destroy());
    downloads += 1;
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(UPDATER_PORT, "127.0.0.1", resolve));
  return {
    downloads: () => downloads,
    stop: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }),
  };
}

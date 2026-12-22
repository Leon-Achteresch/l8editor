import { readFile, writeFile } from "node:fs/promises";

export const UPDATER_PORT = 18777;
export const UPDATER_IDENTIFIER = "com.leon.l8editor.updatertest";
export const UPDATER_BINARY = "l8editor-updatertest";
export const OLD_VERSION = "0.0.1";
export const NEW_VERSION = "0.0.2";

if (import.meta.main) {
  const [publicKeyFile, target] = process.argv.slice(2);
  if (!publicKeyFile || !target) throw new Error("Usage: bun scripts/qa/updater-config.mjs <public key> <directory>");
  const config = {
    productName: "l8editor Updatertest",
    mainBinaryName: UPDATER_BINARY,
    identifier: UPDATER_IDENTIFIER,
    bundle: { createUpdaterArtifacts: true },
    plugins: {
      updater: {
        pubkey: (await readFile(publicKeyFile, "utf8")).trim(),
        endpoints: [`http://127.0.0.1:${UPDATER_PORT}/latest.json`],
        dangerousInsecureTransportProtocol: true,
        windows: { installMode: "passive" },
      },
    },
  };
  for (const [name, version] of [["old", OLD_VERSION], ["new", NEW_VERSION]]) {
    await writeFile(`${target}/updater-${name}.conf.json`, JSON.stringify({ ...config, version }));
  }
}

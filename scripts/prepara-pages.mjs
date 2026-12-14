// Prepara l'output della build per Cloudflare Pages (modalità "advanced": _worker.js).
// dist/client  -> dist/pages/public
// dist/server  -> dist/pages/public/_worker.js/server (senza wrangler.json)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const root = process.cwd();
const dist = join(root, "dist");
const clientDir = join(dist, "client");
const serverDir = join(dist, "server");
const pagesDir = join(dist, "pages");
const publicDir = join(pagesDir, "public");
const workerDir = join(publicDir, "_worker.js");

for (const dir of [clientDir, serverDir]) {
  if (!existsSync(dir)) {
    console.error(`Cartella mancante: ${dir}. Esegui prima "npm run build".`);
    process.exit(1);
  }
}

const serverConfig = JSON.parse(readFileSync(join(serverDir, "wrangler.json"), "utf8"));

rmSync(pagesDir, { recursive: true, force: true });
mkdirSync(publicDir, { recursive: true });

cpSync(clientDir, publicDir, { recursive: true });
cpSync(serverDir, join(workerDir, "server"), {
  recursive: true,
  filter: (src) => basename(src) !== "wrangler.json",
});

writeFileSync(
  join(workerDir, "index.js"),
  `import vinext from "./server/index.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if ((request.method === "GET" || request.method === "HEAD") && !url.pathname.startsWith("/_worker.js")) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    return vinext.fetch(request, env, ctx);
  },
};
`,
);

const pagesConfig = {
  name: process.env.PAGES_PROJECT || "nurseflow",
  pages_build_output_dir: "./public",
  compatibility_date: serverConfig.compatibility_date,
  compatibility_flags: serverConfig.compatibility_flags ?? [],
};
writeFileSync(join(pagesDir, "wrangler.json"), JSON.stringify(pagesConfig, null, 2) + "\n");

console.log(`Output Pages pronto in ${pagesDir} (progetto "${pagesConfig.name}")`);

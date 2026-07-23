import { cp, mkdir, writeFile } from "node:fs/promises";

await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
await cp(".openai/hosting.json", "dist/.openai/hosting.json");

// Sites serves Vite's generated static files through its asset binding.
await writeFile("dist/server/index.js", `export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  }
};\n`);

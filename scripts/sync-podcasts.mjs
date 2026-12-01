// 扫描 public/audio/ 中的音频文件，自动生成 public/audio/manifest.json
import fs from "node:fs";
import path from "node:path";
import { PODCAST_EPISODES } from "../app/lib/podcasts.js";

const audioDir = "d:/demo/stydy/ruankao/public/audio";
fs.mkdirSync(audioDir, { recursive: true });
const files = fs.readdirSync(audioDir).filter((f) => /\.(m4a|mp3|wav|ogg)$/i.test(f));
const available = {};

for (const ep of PODCAST_EPISODES) {
  const match = files.find((f) => f.startsWith(ep.id + "."));
  if (match) available[ep.id] = `/audio/${match}`;
}

fs.writeFileSync(path.join(audioDir, "manifest.json"), JSON.stringify({ available }, null, 2), "utf8");
console.log("Podcast manifest updated:", available);

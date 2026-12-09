// Checks every "## Post N" block in docs/X_THREAD_DRAFT.md against X's 280-char limit
// (with a 270 safety margin). URLs/placeholders count as 23 chars; emoji count as 2.
import { readFileSync } from "node:fs";

const md = readFileSync(new URL("../docs/X_THREAD_DRAFT.md", import.meta.url), "utf8");
const posts = md.split(/^## /m).slice(1).filter((b) => b.startsWith("Post"));
let ok = true;
for (const block of posts) {
  const [title, ...rest] = block.split("\n");
  const text = rest
    .join("\n")
    .split("\n---")[0]
    .split("\n")
    .filter((l) => !/^\[ATTACH/.test(l.trim()))
    .join("\n")
    .trim();
  const normalized = text
    .replace(/https?:\/\/\S+|\[(DEMO_URL|REPO_URL|SEPOLIA_ADDR|TX_URL)\]/g, "x".repeat(23))
    .replace(/\p{Extended_Pictographic}️?/gu, "xx");
  const len = [...normalized].length;
  const pass = len <= 270;
  ok &&= pass;
  console.log(`${pass ? "OK  " : "OVER"} ${String(len).padStart(3)}  ${title.trim()}`);
}
process.exit(ok ? 0 : 1);

import { execFileSync } from "node:child_process";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 30 * 1024 * 1024 });
const objects = git("rev-list", "--objects", "--all").trim().split("\n");
const checks = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/i],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ["OpenAI key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/],
  ["AWS access key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["credential assignment", /(?:password|api[_-]?key|client[_-]?secret|admin[_-]?token)\s*[=:]\s*["']?(?!\s*(?:["']|$|YOUR_|\$\{|os\.environ|settings\.))[A-Za-z0-9_!@#$%^&*+./=-]{12,}/i],
];
let count = 0;
for (const entry of objects) {
  const [sha, ...pathParts] = entry.split(" ");
  const path = pathParts.join(" ");
  if (!path || git("cat-file", "-t", sha).trim() !== "blob") continue;
  if (/(?:^|\/)\.env(?:\.|$)/.test(path) && path !== ".env.example") {
    console.log(`Sensitive filename: ${path}`);
    count++;
  }
  const buffer = execFileSync("git", ["cat-file", "blob", sha], { maxBuffer: 30 * 1024 * 1024 });
  if (buffer.includes(0)) continue;
  const lines = buffer.toString("utf8").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (path === ".env.example" || /^\s*(?:#|\/\/)/.test(lines[i]) || lines[i].includes("secrets.token_urlsafe(")) continue;
    for (const [kind, pattern] of checks) {
      if (pattern.test(lines[i])) {
        console.log(`${kind}: ${path}:${i + 1} (${sha.slice(0, 12)})`);
        count++;
      }
    }
  }
}
console.log(`Audited ${objects.length} reachable objects; ${count} potential findings.`);
process.exitCode = count ? 1 : 0;

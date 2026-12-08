/**
 * `npm run auth:save -- <user1|user2>`: saves a signed-in browser state for the Playwright MCP
 * servers in `.mcp.json` (`playwright-user1`, `playwright-user2`).
 *
 * Opens a browser at the local sign-in page; sign in by hand with the test account, then close the
 * browser window. Playwright writes the cookies and storage (the Clerk session) to
 * `.auth/<user>.json`, which the MCP server of that user loads at its start, so it is signed in
 * without anybody typing a password. Repeat when the Clerk session has ended.
 *
 * `.auth/` holds live sessions of the Clerk development instance: it is gitignored and never leaves
 * this machine.
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const USERS = ["user1", "user2"];
const SIGN_IN_URL = "http://app.localhost:5300/login";

const user = process.argv[2];
if (!USERS.includes(user)) {
  console.error(`Usage: npm run auth:save -- <${USERS.join("|")}>`);
  process.exit(1);
}

const authDir = fileURLToPath(new URL("../.auth/", import.meta.url));
mkdirSync(authDir, { recursive: true });
const statePath = `${authDir}${user}.json`;

console.log(`[auth] sign in as ${user}, then close the browser window; the state goes to .auth/${user}.json`);
const child = spawn("npx", ["playwright", "codegen", `--save-storage=${statePath}`, SIGN_IN_URL], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
child.on("exit", (code) => {
  if (code === 0) console.log(`[auth] saved .auth/${user}.json`);
  process.exit(code ?? 0);
});

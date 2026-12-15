/**
 * `dock mcp install zed` must keep DOCK_API_KEY in the fallback snippet
 * it prints when ~/.config/zed/settings.json can't be parsed (Zed
 * settings are JSONC). Every other client's snippet carries the key;
 * Zed's used to print the bare command, so a pasted block started an
 * unauthenticated MCP server.
 *
 * Offline: --key skips minting, DOCK_API_KEY satisfies ensureAuth, and
 * HOME is a temp dir.
 *
 * Run: `npm test`
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js");
const KEY = "dk_testtoken";

function homeWithZedSettings(contents) {
  const home = mkdtempSync(join(tmpdir(), "dock-cli-zed-test-"));
  const dir = join(home, ".config", "zed");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "settings.json");
  writeFileSync(file, contents, "utf8");
  return { home, file };
}

function installZed(home, extra = []) {
  return spawnSync("node", [CLI, "mcp", "install", "zed", "--key", KEY, ...extra], {
    encoding: "utf-8",
    env: { ...process.env, HOME: home, DOCK_API_KEY: KEY },
  });
}

const JSONC = '// my zed settings\n{ "theme": "One Dark" }\n';

test("zed install --json: unparseable JSONC settings -> snippet carries DOCK_API_KEY", () => {
  const { home, file } = homeWithZedSettings(JSONC);
  try {
    const res = installZed(home, ["--json"]);
    assert.equal(res.status, 0, res.stderr);
    const body = JSON.parse(res.stdout);
    assert.equal(body.error, "config_unparseable");
    assert.equal(body.snippet.context_servers.dock.env.DOCK_API_KEY, KEY);
    assert.equal(readFileSync(file, "utf8"), JSONC, "must not clobber the file");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("zed install (human output): printed fallback block includes the key", () => {
  const { home, file } = homeWithZedSettings(JSONC);
  try {
    const res = installZed(home);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /Couldn't parse existing config/);
    assert.match(res.stdout, /"DOCK_API_KEY": "dk_testtoken"/);
    assert.equal(readFileSync(file, "utf8"), JSONC);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("zed install: valid JSON settings still merge with the key", () => {
  const { home, file } = homeWithZedSettings('{ "theme": "One Dark" }\n');
  try {
    const res = installZed(home, ["--json"]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(JSON.parse(res.stdout).configured, true);
    const written = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(written.theme, "One Dark");
    assert.equal(written.context_servers.dock.env.DOCK_API_KEY, KEY);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

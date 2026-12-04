#!/usr/bin/env node
/**
 * Portable installer for the custom Claude Code status line.
 *
 *   node install.js            # install into ~/.claude
 *   node install.js --dry-run  # show what would change, write nothing
 *
 * Copies statusline.js next to the user's settings.json and patches ONLY the
 * "statusLine" key, leaving every other setting untouched. Existing files are
 * backed up with a timestamp suffix before being overwritten.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");

const DRY = process.argv.includes("--dry-run");

const here = __dirname;
const src = path.join(here, "statusline.js");
// Windows: %USERPROFILE%; POSIX: $HOME. os.homedir() covers both.
const claudeDir = path.join(os.homedir(), ".claude");
const dest = path.join(claudeDir, "statusline.js");
const settingsPath = path.join(claudeDir, "settings.json");

const log = (...a) => console.log(DRY ? "[dry-run]" : "       ", ...a);

function fail(msg) {
  console.error(`\n  ERROR: ${msg}\n`);
  process.exit(1);
}

function backup(file) {
  if (!fs.existsSync(file)) return null;
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const bak = `${file}.bak-${stamp}`;
  if (!DRY) fs.copyFileSync(file, bak);
  return bak;
}

if (!fs.existsSync(src)) fail(`statusline.js not found next to the installer (${src})`);

console.log(`\n  Claude Code status line -> ${claudeDir}\n`);

// 1. ~/.claude must exist (it does once Claude Code has run at least once).
if (!fs.existsSync(claudeDir)) {
  log(`create ${claudeDir}`);
  if (!DRY) fs.mkdirSync(claudeDir, { recursive: true });
}

// 2. Copy the script.
const scriptBak = backup(dest);
if (scriptBak) log(`backup ${path.basename(scriptBak)}`);
log(`copy   statusline.js -> ${dest}`);
if (!DRY) fs.copyFileSync(src, dest);

// 3. Patch settings.json.
// Forward slashes even on Windows: the command string is handed to a shell, and
// a backslash path gets mangled on the way through.
const command = `node ${dest.split(path.sep).join("/")}`;
const statusLine = { type: "command", command, padding: 0 };

let settings = {};
if (fs.existsSync(settingsPath)) {
  // Strip a UTF-8 BOM: JSON.parse chokes on it, and some editors add one.
  const raw = fs.readFileSync(settingsPath, "utf8").replace(/^﻿/, "");
  if (raw.trim()) {
    try {
      settings = JSON.parse(raw);
    } catch (e) {
      fail(`${settingsPath} is not valid JSON (${e.message}). Fix it or move it aside, then re-run.`);
    }
  }
  const prev = settings.statusLine;
  if (prev) log(`replace existing statusLine: ${JSON.stringify(prev)}`);
  const bak = backup(settingsPath);
  if (bak) log(`backup ${path.basename(bak)}`);
} else {
  log(`create ${settingsPath}`);
}

settings.statusLine = statusLine;
log(`set    statusLine = ${JSON.stringify(statusLine)}`);
// Write without a BOM, with a trailing newline.
if (!DRY) fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n", "utf8");

console.log(
  DRY
    ? "\n  Nothing was written. Drop --dry-run to apply.\n"
    : "\n  Done. Restart Claude Code (or run /statusline) to see it.\n"
);

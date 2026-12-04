#!/usr/bin/env node
/**
 * Custom Claude Code status line (Node.js, cross-platform / Windows-safe).
 * Reads the session JSON on stdin and prints a 2-line status bar.
 *
 * Line 1: dir/repo · git branch · model (+ effort/thinking/fast) · agent/PR
 * Line 2: context bar + %  ·  cost  ·  lines +/-  ·  Max 5h & 7d usage
 *
 * Schema ref: https://code.claude.com/docs/en/statusline
 * Every field is accessed defensively — most are optional or nullable.
 */

// ---- ANSI helpers (truecolor) --------------------------------------------
const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const fg = (r, g, b) => `\x1b[38;2;${r};${g};${b}m`;

const YELLOW = fg(215, 175, 0);
const CYAN = fg(80, 200, 220);
const MAGENTA = fg(200, 120, 220);
const GREEN = fg(120, 200, 120);
const RED = fg(230, 90, 90);
const GRAY = fg(120, 120, 120);
const SEP = `${DIM}${GRAY} | ${RESET}`;

// Green -> yellow -> red gradient for a 0..100 percentage.
function gradient(pct) {
  const p = Math.max(0, Math.min(100, pct)) / 100;
  let r, g;
  if (p < 0.5) {
    r = Math.round(2 * p * 255);
    g = 200;
  } else {
    r = 230;
    g = Math.round((1 - 2 * (p - 0.5)) * 200);
  }
  return fg(r, g, 60);
}

// Colored block bar for a percentage.
function bar(pct, width = 14) {
  const p = Math.max(0, Math.min(100, pct));
  const filled = Math.round((p / 100) * width);
  const color = gradient(p);
  return `${color}${"█".repeat(filled)}${DIM}${"░".repeat(width - filled)}${RESET}`;
}

function emojiFor(pct) {
  if (pct >= 90) return "🚨";
  if (pct >= 70) return "🔥";
  if (pct >= 20) return "⚡";
  return "🟢";
}

// Human-friendly "time until reset" from a unix-seconds timestamp.
function untilReset(resetsAt) {
  if (!resetsAt) return "";
  const secs = resetsAt - Math.floor(Date.now() / 1000);
  if (secs <= 0) return "now";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d${h % 24}h`;
  if (h >= 1) return `${h}h${m}m`;
  return `${m}m`;
}

// ---- read stdin -----------------------------------------------------------
let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let d = {};
  try {
    d = JSON.parse(raw || "{}");
  } catch {
    process.stdout.write(`${GRAY}claude-code${RESET}`);
    return;
  }
  process.stdout.write(render(d));
});

// ---- render ---------------------------------------------------------------
function render(d) {
  const line1 = buildLine1(d);
  const line2 = buildLine2(d);
  // Single line: everything joined with the same separator.
  return line2 ? `${line1}${SEP}${line2}` : line1;
}

function baseName(p) {
  if (!p) return "";
  return p.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
}

function buildLine1(d) {
  const parts = [];

  // Directory / repo name
  const repo = d.workspace?.repo?.name;
  const dir = baseName(d.workspace?.current_dir || d.cwd);
  parts.push(`${BOLD}${YELLOW}📁 ${repo || dir || "~"}${RESET}`);

  // Git branch / worktree
  const branch =
    d.worktree?.branch ||
    d.workspace?.git_worktree ||
    d.worktree?.original_branch;
  if (branch) parts.push(`${BOLD}${CYAN}🌿 ${branch}${RESET}`);

  // Model + modifiers
  let model = `${BOLD}${MAGENTA}🤖 ${d.model?.display_name || d.model?.id || "?"}${RESET}`;
  const mods = [];
  if (d.effort?.level) mods.push(d.effort.level);
  if (d.fast_mode) mods.push("fast");
  if (d.thinking?.enabled) mods.push("think");
  if (mods.length) model += ` ${DIM}${GRAY}(${mods.join(",")})${RESET}`;
  parts.push(model);

  // Agent / PR context (only when present)
  if (d.agent?.name) parts.push(`${DIM}${CYAN}⚙ ${d.agent.name}${RESET}`);
  if (d.pr?.number)
    parts.push(`${DIM}${GREEN}⇅ PR#${d.pr.number}${d.pr.review_state ? " " + d.pr.review_state : ""}${RESET}`);

  return parts.join(SEP);
}

function buildLine2(d) {
  const parts = [];

  // Context window usage
  const cw = d.context_window || {};
  if (cw.used_percentage != null) {
    const pct = Math.round(cw.used_percentage);
    parts.push(`${emojiFor(pct)} ${bar(pct)} ${gradient(pct)}${pct}%${RESET} ${DIM}ctx${RESET}`);
  }

  // Cost — API-equivalent estimate, NOT billed on Pro/Max (flat subscription).
  // 2 decimals + thousands grouping so "$3.65" can't be misread as 3649 in es-AR.
  if (d.cost?.total_cost_usd != null) {
    const usd = d.cost.total_cost_usd.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    parts.push(`${YELLOW}💰 $${usd}${RESET}`);
  }

  // Lines added / removed
  const add = d.cost?.total_lines_added || 0;
  const rem = d.cost?.total_lines_removed || 0;
  if (add || rem) {
    parts.push(`${GREEN}+${add}${RESET}${DIM}/${RESET}${RED}-${rem}${RESET}`);
  }

  // Rate limits (Claude.ai Pro/Max only)
  const rl = d.rate_limits || {};
  const rlParts = [];
  if (rl.five_hour?.used_percentage != null) {
    const p = Math.round(rl.five_hour.used_percentage);
    rlParts.push(`${gradient(p)}5h ${bar(p, 8)} ${p}%${RESET}${DIM} ↺${untilReset(rl.five_hour.resets_at)}${RESET}`);
  }
  if (rl.seven_day?.used_percentage != null) {
    const p = Math.round(rl.seven_day.used_percentage);
    rlParts.push(`${gradient(p)}7d ${bar(p, 8)} ${p}%${RESET}${DIM} ↺${untilReset(rl.seven_day.resets_at)}${RESET}`);
  }
  if (rlParts.length) parts.push(rlParts.join(`${DIM}  ${RESET}`));

  return parts.join(SEP);
}

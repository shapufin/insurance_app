#!/usr/bin/env node
/**
 * Structural parity report between a mockup ui-style-graph and an app ui-style-graph.
 *
 * Why this exists: `diff_ui_graphs.mjs` pairs elements by label, which yields zero pairs when the
 * mockup copy and the app copy differ (different Albanian wording, different nav names). Style
 * parity is measurable without that dependency by pairing on primitive type plus a geometry and
 * typography fingerprint instead of text.
 *
 * Usage:
 *   node scripts/parity_report.mjs --mockup <mockup ui-graph.json> --app <app ui-graph.json> \
 *        [--out <file.md>] [--json <file.json>]
 *
 * Exit code 0 always: this is a report, not a gate. A caller decides what counts as aligned.
 */

import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i += 2) {
    const key = argv[i];
    const value = argv[i + 1];
    if (!key?.startsWith("--")) throw new Error(`Unexpected argument: ${key}`);
    out[key.slice(2)] = value;
  }
  return out;
}

function readGraph(file) {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw new Error(`Missing graph: ${abs}`);
  return JSON.parse(fs.readFileSync(abs, "utf8"));
}

const px = (value) => {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return null;
  const match = /(-?\d+(?:\.\d+)?)px/.exec(value);
  return match ? Number(match[1]) : null;
};

const weight = (value) => {
  if (value == null) return null;
  const n = Number(String(value).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
};

const norm = (value) => (value == null ? "" : String(value).trim().toLowerCase());

/** Geometry and typography only. Never text, so copy differences cannot break pairing. */
function fingerprint(node) {
  const c = node.computed || {};
  return {
    height: px(node.bbox?.h),
    width: px(node.bbox?.w),
    fontSize: px(c.fontSize),
    fontWeight: weight(c.fontWeight),
    radius: px(c.borderRadiusNorm ?? c.borderRadius),
    paddingTop: px(c.paddingTop),
    paddingLeft: px(c.paddingLeft),
    borderWidth: px(c.borderTopWidth),
    lineHeight: px(c.lineHeight),
    shadow: norm(c.boxShadowNorm ?? c.boxShadow),
    color: norm(c.colorHex ?? c.color),
    background: norm(c.backgroundColorHex ?? c.backgroundColor),
    transition: norm(c.transitionDuration),
    fontFamily: norm(c.fontFamilyPrimary ?? c.fontFamily),
  };
}

const FINGERPRINT_KEYS = [
  "height",
  "width",
  "fontSize",
  "fontWeight",
  "radius",
  "paddingTop",
  "paddingLeft",
  "borderWidth",
  "lineHeight",
];

/** Relative distance in [0, inf). 0 means identical. Missing values are skipped, not punished. */
function distance(a, b) {
  let total = 0;
  let count = 0;
  for (const key of FINGERPRINT_KEYS) {
    const left = a[key];
    const right = b[key];
    if (left == null || right == null) continue;
    const scale = Math.max(Math.abs(left), Math.abs(right), 1);
    total += Math.abs(left - right) / scale;
    count += 1;
  }
  // Typography and surface colour matter even when geometry matches.
  for (const key of ["color", "background", "shadow", "fontFamily"]) {
    if (!a[key] || !b[key]) continue;
    total += a[key] === b[key] ? 0 : 0.5;
    count += 1;
  }
  return count === 0 ? Number.POSITIVE_INFINITY : total / count;
}

function groupByType(nodes) {
  const map = new Map();
  for (const node of nodes) {
    const type = node.primitiveType || "unknown";
    if (!map.has(type)) map.set(type, []);
    map.get(type).push(node);
  }
  return map;
}

function totalInstances(list) {
  return list.reduce((sum, node) => sum + (node.count || 1), 0);
}

/** Greedy nearest-neighbour pairing inside one primitive type. */
function pairType(mockupNodes, appNodes) {
  const used = new Set();
  const pairs = [];
  for (const mockupNode of mockupNodes) {
    const a = fingerprint(mockupNode);
    let best = null;
    for (const appNode of appNodes) {
      if (used.has(appNode)) continue;
      const d = distance(a, fingerprint(appNode));
      if (!best || d < best.distance) best = { appNode, distance: d };
    }
    if (best) {
      used.add(best.appNode);
      pairs.push({ mockupNode, appNode: best.appNode, distance: best.distance });
    } else {
      pairs.push({ mockupNode, appNode: null, distance: Number.POSITIVE_INFINITY });
    }
  }
  const unmatchedApp = appNodes.filter((node) => !used.has(node));
  return { pairs, unmatchedApp };
}

/**
 * Rank pairing: both sides sorted by rendered area, paired by rank, then rejected when the two
 * sides differ by more than a size ratio. A 30x30 badge is not a comparable counterpart for a
 * 896x166 form card, and pretending it is produces a delta that means nothing.
 */
function pairByRank(mockupNodes, appNodes, maxSizeRatio = 2.5) {
  const area = (node) => Math.sqrt(Math.max(1, (px(node.bbox?.w) || 1) * (px(node.bbox?.h) || 1)));
  const mockupSorted = [...mockupNodes].sort((a, b) => area(b) - area(a));
  const appSorted = [...appNodes].sort((a, b) => area(b) - area(a));
  const pairs = [];
  const limit = Math.max(mockupSorted.length, appSorted.length);
  for (let i = 0; i < limit; i += 1) {
    const mockupNode = mockupSorted[i] ?? null;
    const appNode = appSorted[i] ?? null;
    if (!mockupNode) {
      pairs.push({ mockupNode: null, appNode, distance: Number.POSITIVE_INFINITY, comparable: false });
      continue;
    }
    if (!appNode) {
      pairs.push({ mockupNode, appNode: null, distance: Number.POSITIVE_INFINITY, comparable: false });
      continue;
    }
    const ratio = Math.max(area(mockupNode), area(appNode)) / Math.min(area(mockupNode), area(appNode));
    const comparable = ratio <= maxSizeRatio;
    const d = comparable ? distance(fingerprint(mockupNode), fingerprint(appNode)) : Number.POSITIVE_INFINITY;
    pairs.push({ mockupNode, appNode, distance: d, comparable });
  }
  return {
    pairs,
    unmatchedApp: pairs.filter((pair) => !pair.mockupNode && pair.appNode).map((pair) => pair.appNode),
  };
}

function summarize(pairs) {
  const matched = pairs.filter((pair) => pair.appNode && pair.comparable !== false);
  if (matched.length === 0) return { matched: 0, meanDistance: null, worst: null };
  const sorted = [...matched].sort((a, b) => b.distance - a.distance);
  return {
    matched: matched.length,
    meanDistance: matched.reduce((sum, pair) => sum + pair.distance, 0) / matched.length,
    worst: sorted[0],
  };
}

function deltaRows(pairs) {
  const rows = [];
  for (const pair of pairs) {
    if (!pair.appNode || pair.comparable === false) continue;
    const a = fingerprint(pair.mockupNode);
    const b = fingerprint(pair.appNode);
    const changed = [];
    for (const key of FINGERPRINT_KEYS) {
      if (a[key] == null || b[key] == null) continue;
      if (Math.abs(a[key] - b[key]) >= 0.5) changed.push(`${key} ${a[key]} to ${b[key]}`);
    }
    for (const key of ["color", "background", "fontFamily"]) {
      if (a[key] && b[key] && a[key] !== b[key]) changed.push(`${key} differs`);
    }
    if (changed.length === 0) continue;
    rows.push({
      type: pair.mockupNode.primitiveType,
      distance: pair.distance,
      mockupLabel: (pair.mockupNode.sampleLabels || [])[0] || "",
      appLabel: (pair.appNode.sampleLabels || [])[0] || "",
      changed,
    });
  }
  return rows.sort((a, b) => b.distance - a.distance);
}

function shellFingerprint(graph) {
  const nodes = graph.nodes || [];
  const linkish = nodes.filter((node) => ["button", "link"].includes(node.primitiveType));
  const navish = linkish.filter((node) => {
    const h = px(node.bbox?.h);
    return h != null && h >= 24 && h <= 44;
  });
  const svgCount = nodes.filter((node) => node.primitiveType === "chart" || node.tag === "svg").length;
  const cardCount = nodes.filter((node) => node.primitiveType === "card_surface").length;
  const inputCount = nodes.filter((node) => ["input", "select", "textarea"].includes(node.primitiveType)).length;
  const tableCount = nodes.filter((node) => node.primitiveType === "table").length;
  return {
    nodes: nodes.length,
    tokenCount: Object.keys(graph.tokens || {}).length,
    navItems: totalInstances(navish),
    charts: svgCount,
    cards: totalInstances(nodes.filter((node) => node.primitiveType === "card_surface")),
    inputs: inputCount,
    tables: tableCount,
    headings: totalInstances(nodes.filter((node) => node.primitiveType === "heading")),
    keyframes: (graph.keyframes || []).length,
    a11yFindings: (graph.a11yFindings || []).length,
  };
}

function tokenDiff(mockupGraph, appGraph) {
  const mockup = mockupGraph.tokens || {};
  const app = appGraph.tokens || {};
  const mockupNames = new Set(Object.keys(mockup));
  const appNames = new Set(Object.keys(app));
  const missingInApp = [...mockupNames].filter((name) => !appNames.has(name));
  const extraInApp = [...appNames].filter((name) => !mockupNames.has(name));
  const valueDrift = [];
  for (const name of mockupNames) {
    if (!appNames.has(name)) continue;
    if (String(mockup[name]) !== String(app[name])) {
      valueDrift.push({ name, mockup: mockup[name], app: app[name] });
    }
  }
  return { missingInApp, extraInApp, valueDrift, mockupCount: mockupNames.size, appCount: appNames.size };
}

function buildReport({ mockupGraph, appGraph, mockupPath, appPath }) {
  const mockupNodes = mockupGraph.nodes || [];
  const appNodes = appGraph.nodes || [];
  const mockupByType = groupByType(mockupNodes);
  const appByType = groupByType(appNodes);

  const perType = [];
  for (const [type, mockupList] of [...mockupByType.entries()].sort(
    (a, b) => totalInstances(b[1]) - totalInstances(a[1]),
  )) {
    const appList = appByType.get(type) || [];
    const { pairs, unmatchedApp } = pairByRank(mockupList, appList);
    const summary = summarize(pairs);
    perType.push({
      type,
      mockupTotal: totalInstances(mockupList),
      appTotal: totalInstances(appList),
      mockupVariants: mockupList.length,
      appVariants: appList.length,
      matched: summary.matched,
      meanDistance: summary.meanDistance,
      unmatchedMockup: pairs.filter((pair) => pair.mockupNode && (!pair.appNode || pair.comparable === false)).length,
      unmatchedApp: unmatchedApp.length,
      deltas: deltaRows(pairs),
    });
  }

  const absentTypes = [...mockupByType.keys()].filter((type) => !appByType.has(type));

  return {
    generatedAt: new Date().toISOString(),
    mockup: { path: mockupPath, url: mockupGraph.meta?.url, screen: path.basename(path.dirname(mockupPath)) },
    app: { path: appPath, url: appGraph.meta?.url, screen: path.basename(path.dirname(appPath)) },
    shell: { mockup: shellFingerprint(mockupGraph), app: shellFingerprint(appGraph) },
    tokens: tokenDiff(mockupGraph, appGraph),
    absentTypes,
    perType,
  };
}

function renderMarkdown(report) {
  const lines = [];
  const pct = (value) => (value == null ? "n/a" : `${(value * 100).toFixed(0)}%`);

  lines.push(`# Structural parity: ${report.app.screen} vs ${report.mockup.screen}`);
  lines.push("");
  lines.push(`Generated ${report.generatedAt}`);
  lines.push("");
  lines.push(`- Mockup: \`${report.mockup.url}\` (${report.mockup.screen})`);
  lines.push(`- App: \`${report.app.url}\` (${report.app.screen})`);
  lines.push("");
  lines.push("## Shell fingerprint");
  lines.push("");
  lines.push("| Metric | Mockup | App |");
  lines.push("|---|---:|---:|");
  for (const key of Object.keys(report.shell.mockup)) {
    lines.push(`| ${key} | ${report.shell.mockup[key]} | ${report.shell.app[key]} |`);
  }
  lines.push("");
  lines.push("## Primitive coverage");
  lines.push("");
  lines.push("Distance is a normalised fingerprint gap (geometry, type, surface); 0 is identical, under 0.15 is close.");
  lines.push("");
  lines.push("| Primitive | Mockup instances | App instances | Matched | Mean distance | Mockup only | App only |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|");
  for (const row of report.perType) {
    lines.push(
      `| ${row.type} | ${row.mockupTotal} | ${row.appTotal} | ${row.matched}/${row.mockupVariants} | ${pct(row.meanDistance)} | ${row.unmatchedMockup} | ${row.unmatchedApp} |`,
    );
  }
  lines.push("");
  if (report.absentTypes.length) {
    lines.push(`Primitive types the app does not render at all: ${report.absentTypes.map((t) => `\`${t}\``).join(", ")}.`);
    lines.push("");
  }
  lines.push("## Largest style deltas");
  lines.push("");
  const flat = report.perType.flatMap((row) => row.deltas.map((delta) => ({ ...delta, type: row.type })));
  const top = flat.sort((a, b) => b.distance - a.distance).slice(0, 20);
  if (top.length === 0) {
    lines.push("No paired element differs beyond the reporting threshold.");
  } else {
    lines.push("| Primitive | Mockup sample | App sample | Difference |");
    lines.push("|---|---|---|---|");
    for (const delta of top) {
      const clean = (text) => String(text).replace(/\|/g, "/").slice(0, 40);
      lines.push(`| ${delta.type} | ${clean(delta.mockupLabel)} | ${clean(delta.appLabel)} | ${delta.changed.slice(0, 5).join("; ")} |`);
    }
  }
  lines.push("");
  lines.push("## Token coverage");
  lines.push("");
  lines.push(`Mockup defines ${report.tokens.mockupCount} custom properties, the app ${report.tokens.appCount}.`);
  lines.push("");
  if (report.tokens.missingInApp.length) {
    lines.push(`Missing in the app (${report.tokens.missingInApp.length}):`);
    lines.push("");
    for (const name of report.tokens.missingInApp.slice(0, 40)) lines.push(`- \`${name}\``);
    if (report.tokens.missingInApp.length > 40) lines.push(`- ...and ${report.tokens.missingInApp.length - 40} more`);
    lines.push("");
  }
  if (report.tokens.valueDrift.length) {
    lines.push(`Present in both but with different values (${report.tokens.valueDrift.length}):`);
    lines.push("");
    lines.push("| Token | Mockup | App |");
    lines.push("|---|---|---|");
    for (const drift of report.tokens.valueDrift.slice(0, 30)) {
      lines.push(`| \`${drift.name}\` | ${String(drift.mockup).slice(0, 30)} | ${String(drift.app).slice(0, 30)} |`);
    }
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

const args = parseArgs(process.argv);
if (!args.mockup || !args.app) {
  console.error("Usage: node scripts/parity_report.mjs --mockup <graph.json> --app <graph.json> [--out report.md] [--json report.json]");
  process.exit(2);
}

const mockupGraph = readGraph(args.mockup);
const appGraph = readGraph(args.app);
const report = buildReport({ mockupGraph, appGraph, mockupPath: path.resolve(args.mockup), appPath: path.resolve(args.app) });
const markdown = renderMarkdown(report);

if (args.out) {
  fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
  fs.writeFileSync(path.resolve(args.out), markdown, "utf8");
  console.log(`wrote ${path.resolve(args.out)}`);
} else {
  process.stdout.write(markdown);
}

if (args.json) {
  fs.mkdirSync(path.dirname(path.resolve(args.json)), { recursive: true });
  fs.writeFileSync(path.resolve(args.json), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`wrote ${path.resolve(args.json)}`);
}

const matched = report.perType.reduce((sum, row) => sum + row.matched, 0);
const expected = report.perType.reduce((sum, row) => sum + row.mockupVariants, 0);
console.log(`paired ${matched}/${expected} mockup variants, ${report.absentTypes.length} primitive types absent from the app`);

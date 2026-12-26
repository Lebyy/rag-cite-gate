import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractCitationNumbers, validateAnswer } from "../src/gate.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "src", "cli.js");
const chunks = [
  { id: "refunds-2026" },
  { reference_id: "shipping-2026" },
  { id: "warranty-2026" },
];

function runCli(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
}

function withTempFile(name, content, fn) {
  const dir = mkdtempSync(join(tmpdir(), "rag-cite-gate-"));
  const path = join(dir, name);
  writeFileSync(path, content);
  try {
    return fn(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("valid citations resolve to retrieved chunk IDs", () => {
  const report = validateAnswer({
    answer: "Refunds [1]. Shipping [2, 3].",
    retrieved: chunks,
  });
  assert.equal(report.ok, true);
  assert.equal(report.citationCount, 3);
  assert.equal(report.uniqueCitationCount, 3);
  assert.deepEqual(report.resolvedCitations, [
    { citation: 1, chunkId: "refunds-2026" },
    { citation: 2, chunkId: "shipping-2026" },
    { citation: 3, chunkId: "warranty-2026" },
  ]);
  assert.deepEqual(report.findings, []);
});

test("flags an out-of-range citation", () => {
  const report = validateAnswer({ answer: "Warranty [7].", retrieved: chunks });
  assert.equal(report.ok, false);
  assert.deepEqual(report.findings, [
    {
      code: "citation_out_of_range",
      citation: 7,
      marker: "[7]",
      retrievedCount: 3,
      message:
        "Citation [7] does not resolve to a retrieved chunk (valid range: 1-3).",
    },
  ]);
});

test("treats zero as an out-of-range citation", () => {
  const report = validateAnswer({ answer: "Zero [0].", retrieved: chunks });
  assert.equal(report.ok, false);
  assert.equal(report.findings[0].code, "citation_out_of_range");
  assert.equal(report.findings[0].citation, 0);
});

test("expands comma lists and ranges", () => {
  const report = validateAnswer({
    answer: "A [1, 3] B [1-3] C [2–3].",
    retrieved: chunks,
  });
  assert.equal(report.ok, true);
  assert.equal(report.citationCount, 7);
  assert.equal(report.uniqueCitationCount, 3);
});

test("ignores fenced code blocks and inline code", () => {
  const report = validateAnswer({
    answer: "```text\n[9]\n```\n`[8]` and [1].",
    retrieved: chunks,
  });
  assert.equal(report.ok, true);
  assert.equal(report.citationCount, 1);
  assert.equal(report.uniqueCitationCount, 1);
});

test("counts linked citation numbers and skips image alt labels", () => {
  const report = validateAnswer({
    answer: "See [1](https://example.com) and ![9](image.png).",
    retrieved: chunks,
  });
  assert.equal(report.ok, true);
  assert.equal(report.citationCount, 1);
  assert.equal(report.uniqueCitationCount, 1);
});

test("flags a reversed range", () => {
  const report = validateAnswer({ answer: "Broken [3-1].", retrieved: chunks });
  assert.equal(report.ok, false);
  assert.equal(report.findings[0].code, "invalid_citation_range");
  assert.match(report.findings[0].message, /reversed/);
});

test("minimum citations use distinct cited chunks", () => {
  const report = validateAnswer({
    answer: "Repeated [1] and [1].",
    retrieved: chunks,
    minCitations: 2,
  });
  assert.equal(report.ok, false);
  assert.equal(report.citationCount, 2);
  assert.equal(report.uniqueCitationCount, 1);
  assert.equal(report.findings[0].code, "too_few_citations");
});

test("empty answer passes without a minimum", () => {
  const report = validateAnswer({ answer: "", retrieved: chunks });
  assert.equal(report.ok, true);
  assert.equal(report.citationCount, 0);
});

test("rejects invalid core inputs", () => {
  assert.throws(
    () => validateAnswer({ answer: "x", retrieved: {} }),
    /retrieved must be an array/,
  );
  assert.throws(
    () => validateAnswer({ answer: 3, retrieved: chunks }),
    /answer must be a string/,
  );
  assert.throws(
    () => validateAnswer({ answer: "x", retrieved: chunks, minCitations: -1 }),
    /minCitations/,
  );
});

test("CLI bad example exits 1 and emits JSON", () => {
  const result = runCli([
    "--retrieved",
    join(ROOT, "examples", "retrieved.json"),
    "--answer",
    join(ROOT, "examples", "answer-bad.md"),
    "--min-citations",
    "3",
  ]);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.findings[0].code, "citation_out_of_range");
});

test("CLI reports a conforming example", () => {
  const result = runCli([
    "--retrieved",
    join(ROOT, "examples", "retrieved.json"),
    "--answer",
    join(ROOT, "examples", "answer.md"),
  ]);
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.citationCount, 3);
});

test("CLI rejects invalid JSON with exit 2", () => {
  withTempFile("bad.json", "{", (path) => {
    const result = runCli([
      "--retrieved",
      path,
      "--answer",
      join(ROOT, "examples", "answer.md"),
    ]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Invalid JSON/);
  });
});

test("CLI prints usage for --help", () => {
  const result = runCli(["--help"]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage: rag-cite-gate/);
});

#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { validateAnswer } from "./gate.js";

const USAGE = `Usage: rag-cite-gate --retrieved <file.json> --answer <file.md> [--min-citations <n>]

Validate [n] citation markers against an ordered retrieved-chunk list.
Exit 0: conforming. Exit 1: findings. Exit 2: invalid input/usage.`;

class InputError extends Error {}

async function readText(path, label) {
  try {
    return await readFile(path, "utf8");
  } catch {
    throw new InputError(`Could not read ${label} file: ${path}`);
  }
}

async function loadRetrieved(path) {
  const raw = await readText(path, "retrieved");
  try {
    return JSON.parse(raw);
  } catch {
    throw new InputError(`Invalid JSON in retrieved file: ${path}`);
  }
}

async function main() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        retrieved: { type: "string" },
        answer: { type: "string" },
        "min-citations": { type: "string" },
        help: { type: "boolean", short: "h" },
      },
      allowPositionals: false,
    }));
  } catch (error) {
    throw new InputError(error.message);
  }

  if (values.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (!values.retrieved || !values.answer) {
    throw new InputError("Missing required --retrieved and --answer files.");
  }

  const minRaw = values["min-citations"] ?? "0";
  if (!/^\d+$/.test(minRaw)) {
    throw new InputError("--min-citations must be a non-negative integer.");
  }
  const minCitations = Number(minRaw);

  const answer = await readText(values.answer, "answer");
  const retrieved = await loadRetrieved(values.retrieved);
  let report;
  try {
    report = validateAnswer({ answer, retrieved, minCitations });
  } catch (error) {
    throw new InputError(error.message);
  }

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  return report.ok ? 0 : 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  process.stderr.write(`${JSON.stringify({ error: error.message })}\n`);
  process.exitCode = 2;
}

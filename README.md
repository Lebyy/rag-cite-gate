<div align="center">

<img src="assets/banner.svg" alt="RAG Cite Gate: retrieved chunks flow through a citation gate into a checked answer" width="100%" />

### 🔎 Deterministic citation-boundary checks for RAG answers

A tiny, local-first CLI that catches **invented, misnumbered, or missing `[n]` citations** before a RAG answer ships — with no model calls, no network, and no runtime dependencies.

[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-3B82F6?style=for-the-badge)](#-what-it-checks)
[![Tests](https://img.shields.io/badge/tests-14_passing-22D3A6?style=for-the-badge&logo=githubactions&logoColor=white)](test/gate.test.js)
[![License](https://img.shields.io/badge/license-MIT-22C55E?style=for-the-badge)](LICENSE)
[![Status](https://img.shields.io/badge/status-MVP-FBBF24?style=for-the-badge)](#-scope-and-limits)

[**Run the demo**](#-run-it) · [**How it works**](#-how-it-works) · [**Validation gate**](https://github.com/Lebyy/rag-cite-gate/issues/1) · [**Found a bug?**](https://github.com/Lebyy/rag-cite-gate/issues)

</div>

---

## ✨ Why this exists

RAG answers often cite by position: `[1]`, `[2, 3]`, `[1-3]`. If the model invents a number, cites zero, reverses a range, or the retrieval list changes under it, the answer can still look grounded while pointing at nothing.

Public reports describe the gap: [Hybrid-Search-RAG #41](https://github.com/romiluz13/Hybrid-Search-RAG/issues/41) asks for post-validation of citation numbers against retrieved reference IDs, and [RAGFlow #24091](https://github.com/infiniflow/ragflow/issues/24091) reports claim validation accepting ungrounded claims and anchors pointing at the wrong chunk.

This MVP takes the smallest independently useful slice: **a repeatable citation check over the answer and its retrieved list**.

> Valid IDs are not proof of semantic support.
> This checks citation boundaries, not truth.

## 🚀 Run it

Requires **Node.js 20+**. No install step.

```sh
npm test
npm run demo
```

The conforming example exits `0` and emits a JSON report:

```json
{
  "ok": true,
  "retrievedCount": 3,
  "citationCount": 3,
  "uniqueCitationCount": 3,
  "findings": []
}
```

Try the bad example to see a finding and exit `1`:

```sh
node src/cli.js --retrieved examples/retrieved.json --answer examples/answer-bad.md
```

## 🧭 What it checks

| Signal | Example | Finding |
|---|---|---|
| 🧩 Out-of-range or invented citation | `[7]` with 3 chunks | `citation_out_of_range` |
| 0️⃣ Zero citation | `[0]` | `citation_out_of_range` |
| 🔁 Reversed range | `[3-1]` | `invalid_citation_range` |
| 📉 Too few distinct citations | `--min-citations 2` with one cited chunk | `too_few_citations` |
| 🧼 Malformed input | invalid JSON or missing flags | exit `2` |

Citations inside fenced code blocks, inline code, and image alt labels are ignored. Linked citations such as `[1](https://example.com)` are counted.

## 🏗️ How it works

<div align="center">
<img src="assets/flow.svg" alt="Flow: retrieved.json and answer.md enter validateAnswer; the gate emits JSON findings and exit codes 0, 1, or 2" width="100%" />
</div>

`src/cli.js` reads local files → `src/gate.js` parses citation markers and checks them against the ordered retrieved list → the CLI maps the result to exit `0` (conforming), `1` (findings), or `2` (invalid input).

### Input shape

`retrieved.json` is an ordered array. Each item is a chunk ID string or an object with `id` or `reference_id`:

```json
[
  { "id": "refunds-2026", "text": "Refunds are available within 30 days of purchase." },
  { "reference_id": "shipping-2026", "text": "Orders ship within two business days." }
]
```

`answer.md` is plain text or Markdown containing bracket citations. The CLI validates every marker against the 1-based retrieved order.

## 🧪 Invariants tested

1. Every emitted `[n]` resolves to a retrieved position.
2. Zero and out-of-range citations fail.
3. Comma lists and ranges expand, and reversed ranges fail.
4. Fenced code, inline code, and image alt labels are not citations.
5. Linked citation numbers are counted.
6. Minimum citations count distinct chunks, not repeated markers.
7. Invalid core inputs are rejected; CLI invalid input exits `2`.

`npm test` runs the Node.js test runner against the evaluator and CLI. Current suite: **14 passing tests**.

## 🔍 Scope and limits

- ✅ deterministic, local, zero runtime dependencies
- ✅ numeric bracket markers and ordered retrieved lists
- ✅ structured findings and CI-friendly exit codes
- ❌ no model calls, semantic support scoring, or claim verification
- ❌ no source fetching, PDF parsing, chunking, or reranking
- ❌ no provider-specific citation APIs or dashboard

Passing fixtures only prove those fixtures conform. Valid citation IDs do **not** prove the cited chunk supports the sentence. Quote and claim fidelity is future work.

## 📣 Validation

The gate passed an evidence review based on three public issue reports and one low-adoption direct tool. No adoption, stars, benchmark, or production-impact claims yet.

- [Open validation issue #1](https://github.com/Lebyy/rag-cite-gate/issues/1)
- If you have a malformed or misnumbered RAG answer, share a **sanitized synthetic fixture** — no secrets, tokens, or private data.

## 📄 License

MIT © Lebyy

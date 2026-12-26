function chunkIdOf(chunk) {
  if (typeof chunk === "string") return chunk;
  if (!chunk || typeof chunk !== "object" || Array.isArray(chunk)) return undefined;
  return chunk.id ?? chunk.reference_id;
}

export function extractCitationNumbers(answer) {
  if (typeof answer !== "string") {
    throw new TypeError("answer must be a string");
  }

  const sanitized = answer
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/`[^`\n]*`/g, " ");

  const citationNumbers = [];
  const findings = [];
  const seenRangeFindings = new Set();
  const marker = /(?<!\\)\[([^\[\]]+)\]/g;
  let match;

  while ((match = marker.exec(sanitized)) !== null) {
    if (match.index > 0 && sanitized[match.index - 1] === "!") continue;
    const inner = match[1].trim();
    if (!inner || !/^[0-9\s,\-\u2013]+$/.test(inner)) continue;

    const parts = inner.split(",").map((part) => part.trim()).filter(Boolean);
    for (const part of parts) {
      const range = part.match(/^(\d+)\s*[-\u2013]\s*(\d+)$/);
      if (range) {
        const start = Number(range[1]);
        const end = Number(range[2]);
        if (start > end) {
          const key = `${start}-${end}`;
          if (!seenRangeFindings.has(key)) {
            seenRangeFindings.add(key);
            findings.push({
              code: "invalid_citation_range",
              marker: `[${part.replace(/\s+/g, "")}]`,
              start,
              end,
              message: `Citation range [${part}] is reversed (${start} > ${end}).`,
            });
          }
          continue;
        }
        for (let number = start; number <= end; number += 1) {
          citationNumbers.push(number);
        }
      } else if (/^\d+$/.test(part)) {
        citationNumbers.push(Number(part));
      }
    }
  }

  return { citationNumbers, findings };
}

export function validateAnswer({ answer, retrieved, minCitations = 0 } = {}) {
  if (typeof answer !== "string") {
    throw new TypeError("answer must be a string");
  }
  if (!Array.isArray(retrieved)) {
    throw new TypeError("retrieved must be an array");
  }
  if (!Number.isInteger(minCitations) || minCitations < 0) {
    throw new TypeError("minCitations must be a non-negative integer");
  }

  const { citationNumbers, findings } = extractCitationNumbers(answer);
  const retrievedCount = retrieved.length;
  const uniqueNumbers = [...new Set(citationNumbers)].sort((a, b) => a - b);
  const resolvedCitations = [];

  for (const number of uniqueNumbers) {
    if (number < 1 || number > retrievedCount) {
      findings.push({
        code: "citation_out_of_range",
        citation: number,
        marker: `[${number}]`,
        retrievedCount,
        message:
          retrievedCount === 0
            ? `Citation [${number}] has no retrieved chunks to resolve against.`
            : `Citation [${number}] does not resolve to a retrieved chunk (valid range: 1-${retrievedCount}).`,
      });
      continue;
    }

    const chunkId = chunkIdOf(retrieved[number - 1]);
    resolvedCitations.push({
      citation: number,
      chunkId: chunkId === undefined ? null : chunkId,
    });
  }

  const uniqueCitationCount = uniqueNumbers.length;
  if (uniqueCitationCount < minCitations) {
    findings.push({
      code: "too_few_citations",
      minimum: minCitations,
      actual: uniqueCitationCount,
      message: `Answer cites ${uniqueCitationCount} distinct chunk(s); minimum is ${minCitations}.`,
    });
  }

  return {
    ok: findings.length === 0,
    retrievedCount,
    citationCount: citationNumbers.length,
    uniqueCitationCount,
    minCitations,
    resolvedCitations,
    findings,
  };
}

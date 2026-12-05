import { Fragment, useMemo } from "react";
import katex from "katex";
import { cn } from "@/lib/utils";

type Segment =
  | { kind: "text"; value: string }
  | { kind: "math"; value: string; display: boolean };

const DELIMITER =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g;

const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁺": "+",
  "⁻": "-",
  "ⁿ": "n",
  "ⁱ": "i",
};

const SUBSCRIPTS: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₊": "+",
  "₋": "-",
  "ₙ": "n",
  "ᵢ": "i",
};

function groupScripts(value: string, table: Record<string, string>): string {
  return value.replace(
    new RegExp(`[${Object.keys(table).join("")}]+`, "g"),
    (run) => `^{${Array.from(run).map((char) => table[char] ?? char).join("")}}`,
  );
}

function normalizeMath(value: string): string {
  return groupScripts(
    groupScripts(value, SUPERSCRIPTS),
    SUBSCRIPTS,
  )
    .replace(/√\s*\(([^)]+)\)/g, "\\sqrt{$1}")
    .replace(/√\s*([A-Za-z0-9]+)/g, "\\sqrt{$1}")
    .replace(/[−–]/g, "-")
    .replace(/×/g, "\\times ")
    .replace(/÷/g, "\\div ")
    .replace(/·/g, "\\cdot ")
    .replace(/±/g, "\\pm ")
    .replace(/∞/g, "\\infty ")
    .replace(/π/g, "\\pi ")
    .replace(/θ/g, "\\theta ")
    .replace(/α/g, "\\alpha ")
    .replace(/β/g, "\\beta ")
    .replace(/γ/g, "\\gamma ")
    .replace(/δ/g, "\\delta ")
    .replace(/Δ/g, "\\Delta ")
    .replace(/Σ/g, "\\sum ")
    .replace(/∫/g, "\\int ")
    .replace(/≤/g, "\\le ")
    .replace(/≥/g, "\\ge ")
    .replace(/≠/g, "\\neq ")
    .replace(/≈/g, "\\approx ")
    .replace(/→/g, "\\to ")
    .replace(/(?<!\\)%/g, "\\%")
    .replace(/(?<!\\)#/g, "\\#")
    .trim();
}

function looksLikeFormula(line: string): boolean {
  const value = line.trim();
  if (!value || value.length > 140) return false;
  if (/^[•\-–*]\s/.test(value)) return false;
  if (/^(example|note|figure|table|source|answer|question)\b/i.test(value)) return false;
  if (/[?]$/.test(value)) return false;

  const words = value.split(/\s+/).filter(Boolean);
  const letters = value.replace(/[^A-Za-z]/g, "").length;
  const proseWords = words.filter(
    (word) =>
      /^[A-Za-z]{4,}$/.test(word) &&
      !/^(sqrt|sin|cos|tan|log|ln|max|min|where|then|and|or|if|for|when|given|find)$/i.test(
        word,
      ),
  ).length;
  const mathSignals = (
    value.match(/[=+^_√∑∫πθαβγΔΣ∞≤≥≠≈±×÷·→]/g) ?? []
  ).length;
  const equations = (value.match(/=/g) ?? []).length;
  const short = words.length <= 10;

  if (proseWords > 1) return false;
  if (letters > 36) return false;
  if (equations > 0 && short && mathSignals >= 1) return true;
  if (
    mathSignals >= 2 &&
    short &&
    letters <= 24 &&
    /[0-9A-Za-z]/.test(value)
  ) {
    return true;
  }
  return false;
}

function wrapInlineMath(line: string): string {
  return line
    .replace(
      /\b([A-Za-z][A-Za-z0-9]*)([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ₀₁₂₃₄₅₆₇₈₉₊₋ₙᵢ]+)\b/g,
      (_, base: string, script: string) =>
        `$${base}${groupScripts(groupScripts(script, SUPERSCRIPTS), SUBSCRIPTS)}$`,
    )
    .replace(
      /\b([A-Za-z])\s*\^\s*([0-9A-Za-z]+)\b/g,
      (_, base: string, power: string) => `$${base}^{${power}}$`,
    )
    .replace(
      /\b([A-Za-z0-9πθαβγΔΣ∫√∞≤≥≠≈·×÷]*[πθαβγΔΣ∫√∞≤≥≠≈][A-Za-z0-9πθαβγΔΣ∫√∞≤≥≠≈·×÷]*)\b/g,
      (token) => `$${normalizeMath(token)}$`,
    );
}

function autoDelimitMath(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      if (!line.trim()) return line;
      if (looksLikeFormula(line)) {
        return `$$${normalizeMath(line)}$$`;
      }
      return wrapInlineMath(line);
    })
    .join("\n");
}

function toSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(DELIMITER)) {
    const index = match.index ?? 0;
    if (index > last) {
      segments.push({ kind: "text", value: text.slice(last, index) });
    }
    const raw = match[0];
    if (raw.startsWith("$$")) {
      segments.push({
        kind: "math",
        value: normalizeMath(raw.slice(2, -2)),
        display: true,
      });
    } else if (raw.startsWith("\\[")) {
      segments.push({
        kind: "math",
        value: normalizeMath(raw.slice(2, -2)),
        display: true,
      });
    } else if (raw.startsWith("\\(")) {
      segments.push({
        kind: "math",
        value: normalizeMath(raw.slice(2, -2)),
        display: false,
      });
    } else {
      segments.push({
        kind: "math",
        value: normalizeMath(raw.slice(1, -1)),
        display: false,
      });
    }
    last = index + raw.length;
  }
  if (last < text.length) {
    segments.push({ kind: "text", value: text.slice(last) });
  }
  return segments;
}

function resolveSegments(text: string): Segment[] {
  return toSegments(text).flatMap((segment) =>
    segment.kind === "text"
      ? toSegments(autoDelimitMath(segment.value))
      : [segment],
  );
}

function renderMath(value: string, display: boolean): string {
  if (!value) return "";
  try {
    return katex.renderToString(value, {
      displayMode: display,
      throwOnError: false,
      strict: false,
      trust: false,
      output: "html",
    });
  } catch {
    return value;
  }
}

/**
 * Renders plain text, Markdown-ish answers, and common math notation. Existing
 * LaTeX delimiters are respected; formula-looking lines and Unicode scripts are
 * upgraded automatically so extracted PDFs still read like mathematics.
 */
export function MathText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const segments = useMemo(() => resolveSegments(text), [text]);

  return (
    <span className={cn("math-text", className)}>
      {segments.map((segment, index) => {
        if (segment.kind === "text") {
          return (
            <span key={index} className="whitespace-pre-line">
              {segment.value}
            </span>
          );
        }
        return (
          <Fragment key={index}>
            {segment.display ? (
              <span
                className="my-2 block overflow-x-auto text-center"
                dangerouslySetInnerHTML={{
                  __html: renderMath(segment.value, true),
                }}
              />
            ) : (
              <span
                className="inline-block max-w-full overflow-x-auto align-middle"
                dangerouslySetInnerHTML={{
                  __html: renderMath(segment.value, false),
                }}
              />
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

/**
 * Removes every comment from a TypeScript or TSX file.
 *
 * Uses the compiler's own scanner rather than a regular expression, so a "//"
 * inside a string or a URL, a "/*" inside a regex literal, and a JSX text node
 * that happens to contain either are all left alone.
 */
function commentRanges(text: string, file: ts.SourceFile): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const seen = new Set<string>();
  const visit = (node: ts.Node) => {
    for (const list of [
      ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [],
      ts.getTrailingCommentRanges(text, node.getEnd()) ?? [],
    ]) {
      for (const range of list) {
        const key = `${range.pos}:${range.end}`;
        if (!seen.has(key)) {
          seen.add(key);
          ranges.push([range.pos, range.end]);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return ranges.sort((a, b) => a[0] - b[0]);
}

for (const path of process.argv.slice(2)) {
  const text = readFileSync(path, "utf8");
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let out = text;
  for (const [pos, end] of commentRanges(text, file).reverse()) {
    // Take the newline the comment sat on with it when it was on its own line.
    let from = pos;
    let to = end;
    const lineStart = out.lastIndexOf("\n", pos - 1) + 1;
    if (out.slice(lineStart, pos).trim() === "") {
      from = lineStart;
      if (out[to] === "\n") to += 1;
    } else if (out.slice(lineStart, pos).endsWith(" ")) {
      from = pos - (out.slice(lineStart, pos).length - out.slice(lineStart, pos).trimEnd().length);
    }
    out = out.slice(0, from) + out.slice(to);
  }
  // Collapse the blank runs a removed block comment leaves behind.
  out = out.replace(/\n{3,}/g, "\n\n").replace(/\{\n\n/g, "{\n").replace(/\n\n(\s*\})/g, "\n$1");
  writeFileSync(path, out);
}

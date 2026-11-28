// A small Markdown reader for model answers. It returns a tree, never HTML:
// the UI renders each node as an element, so raw HTML in an answer stays text.

export type Inline =
    | { type: "text"; text: string }
    | { type: "strong" | "em" | "del"; children: Inline[] }
    | { type: "code"; text: string }
    | { type: "link"; url: string; children: Inline[] };

export type Block =
    | { type: "heading"; level: number; children: Inline[] }
    | { type: "paragraph"; lines: Inline[][] }
    | { type: "list"; ordered: boolean; start: number; items: Block[][] }
    | { type: "code"; text: string }
    | { type: "quote"; children: Block[] }
    | { type: "table"; header: Inline[][]; rows: Inline[][][] }
    | { type: "rule" };

const MAX_DEPTH = 8;
const ESCAPABLE = "\\`*_~[]()#+-.!|>";

const isWordChar = (char: string | undefined) =>
    char !== undefined && /[\p{L}\p{N}]/u.test(char);
const isSpace = (char: string | undefined) =>
    char === undefined || /\s/.test(char);

function pushText(nodes: Inline[], text: string) {
    if (!text) return;
    const last = nodes[nodes.length - 1];
    if (last?.type === "text") last.text += text;
    else nodes.push({ type: "text", text });
}

/** Index of the closing delimiter for an opener at `from`, or -1. */
function findClosing(text: string, delim: string, from: number) {
    const char = delim[0];
    for (let j = from; j <= text.length - delim.length; j++) {
        if (text[j] === "\\") {
            j++;
            continue;
        }
        if (text[j] === "`") {
            // Skip a whole code span, matched by a run of the same length.
            let run = 0;
            while (text[j + run] === "`") run++;
            const end = text.indexOf("`".repeat(run), j + run);
            j = end === -1 ? j + run - 1 : end + run - 1;
            continue;
        }
        if (!text.startsWith(delim, j) || isSpace(text[j - 1])) continue;
        // In a run longer than the delimiter ("***"), close at its end so the
        // inner emphasis keeps its own marker.
        let runEnd = j;
        while (text[runEnd] === char) runEnd++;
        const close = delim.length === 1 ? j : runEnd - delim.length;
        if (delim.length === 1 && runEnd - j === 2) {
            j = runEnd - 1;
            continue;
        }
        if (close <= from) continue;
        if (char === "_" && isWordChar(text[close + delim.length])) continue;
        return close;
    }
    return -1;
}

export function parseInline(text: string, depth = 0): Inline[] {
    const nodes: Inline[] = [];
    let i = 0;
    while (i < text.length) {
        const char = text[i];
        if (char === "\\" && ESCAPABLE.includes(text[i + 1] ?? "")) {
            pushText(nodes, text[i + 1]);
            i += 2;
            continue;
        }
        if (char === "`") {
            let run = 0;
            while (text[i + run] === "`") run++;
            const fence = "`".repeat(run);
            const end = text.indexOf(fence, i + run);
            if (end !== -1) {
                let code = text.slice(i + run, end);
                if (
                    code.length > 2 &&
                    code.startsWith(" ") &&
                    code.endsWith(" ")
                )
                    code = code.slice(1, -1);
                nodes.push({ type: "code", text: code });
                i = end + run;
                continue;
            }
            pushText(nodes, fence);
            i += run;
            continue;
        }
        if (char === "[" && depth < MAX_DEPTH) {
            const labelEnd = text.indexOf("](", i + 1);
            const urlEnd = labelEnd === -1 ? -1 : text.indexOf(")", labelEnd);
            if (
                labelEnd > i + 1 &&
                text.indexOf("]", i + 1) === labelEnd &&
                urlEnd !== -1
            ) {
                nodes.push({
                    type: "link",
                    url: text.slice(labelEnd + 2, urlEnd).trim(),
                    children: parseInline(
                        text.slice(i + 1, labelEnd),
                        depth + 1,
                    ),
                });
                i = urlEnd + 1;
                continue;
            }
        }
        if (
            (char === "*" || char === "_" || char === "~") &&
            depth < MAX_DEPTH
        ) {
            const double = text[i + 1] === char;
            const delim = double ? char + char : char;
            const opensWord = !isSpace(text[i + delim.length]);
            const boundary = char !== "_" || !isWordChar(text[i - 1]);
            if ((char !== "~" || double) && opensWord && boundary) {
                const close = findClosing(text, delim, i + delim.length);
                if (close !== -1) {
                    nodes.push({
                        type: char === "~" ? "del" : double ? "strong" : "em",
                        children: parseInline(
                            text.slice(i + delim.length, close),
                            depth + 1,
                        ),
                    });
                    i = close + delim.length;
                    continue;
                }
            }
            pushText(nodes, delim);
            i += delim.length;
            continue;
        }
        pushText(nodes, char);
        i++;
    }
    return nodes;
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const LIST = /^(\s*)([-*+]|(\d{1,9})[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const ALIGN_CELL = /^:?-+:?$/;

const isBlank = (line: string) => line.trim() === "";
const indentOf = (line: string) => line.length - line.trimStart().length;

function splitRow(line: string) {
    let row = line.trim();
    if (row.startsWith("|")) row = row.slice(1);
    if (row.endsWith("|") && !row.endsWith("\\|")) row = row.slice(0, -1);
    // A manual scan rather than a lookbehind regex, which older WebKit
    // versions refuse to parse at all.
    const cells: string[] = [];
    let cell = "";
    for (let i = 0; i < row.length; i++) {
        if (row[i] === "\\" && row[i + 1] === "|") {
            cell += "\\|";
            i++;
        } else if (row[i] === "|") {
            cells.push(cell.trim());
            cell = "";
        } else cell += row[i];
    }
    cells.push(cell.trim());
    return cells;
}

function isTableStart(lines: string[], i: number) {
    const next = lines[i + 1];
    if (!lines[i].includes("|") || next === undefined) return false;
    const align = splitRow(next);
    return (
        align.every((cell) => ALIGN_CELL.test(cell)) &&
        align.length === splitRow(lines[i]).length
    );
}

function startsBlock(lines: string[], i: number) {
    const line = lines[i];
    return (
        FENCE.test(line) ||
        HEADING.test(line) ||
        RULE.test(line) ||
        QUOTE.test(line) ||
        LIST.test(line) ||
        isTableStart(lines, i)
    );
}

function parseBlocks(lines: string[], depth: number): Block[] {
    const blocks: Block[] = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (isBlank(line)) {
            i++;
            continue;
        }

        const fence = FENCE.exec(line);
        if (fence) {
            const marker = fence[1];
            const body: string[] = [];
            i++;
            while (i < lines.length) {
                const close = FENCE.exec(lines[i]);
                if (
                    close &&
                    close[1][0] === marker[0] &&
                    close[1].length >= marker.length &&
                    isBlank(lines[i].slice(close[0].length))
                )
                    break;
                body.push(lines[i]);
                i++;
            }
            i++;
            blocks.push({ type: "code", text: body.join("\n") });
            continue;
        }

        const heading = HEADING.exec(line);
        if (heading) {
            blocks.push({
                type: "heading",
                level: heading[1].length,
                children: parseInline(heading[2]),
            });
            i++;
            continue;
        }

        if (RULE.test(line)) {
            blocks.push({ type: "rule" });
            i++;
            continue;
        }

        if (QUOTE.test(line) && depth < MAX_DEPTH) {
            const body: string[] = [];
            while (i < lines.length) {
                const quoted = QUOTE.exec(lines[i]);
                if (!quoted) break;
                body.push(quoted[1]);
                i++;
            }
            blocks.push({
                type: "quote",
                children: parseBlocks(body, depth + 1),
            });
            continue;
        }

        if (isTableStart(lines, i)) {
            const header = splitRow(line);
            const rows: Inline[][][] = [];
            i += 2;
            while (
                i < lines.length &&
                !isBlank(lines[i]) &&
                lines[i].includes("|")
            ) {
                const cells = splitRow(lines[i]);
                rows.push(
                    header.map((_, c) =>
                        cells[c] === undefined ? [] : parseInline(cells[c]),
                    ),
                );
                i++;
            }
            blocks.push({
                type: "table",
                header: header.map((cell) => parseInline(cell)),
                rows,
            });
            continue;
        }

        const list = LIST.exec(line);
        if (list && depth < MAX_DEPTH) {
            const ordered = list[3] !== undefined;
            const contentIndent = list[0].length - list[4].length;
            const items: string[][] = [];
            while (i < lines.length) {
                const current = lines[i];
                const item = LIST.exec(current);
                if (
                    item &&
                    indentOf(current) < contentIndent &&
                    (item[3] !== undefined) === ordered
                ) {
                    items.push([item[4]]);
                    i++;
                    continue;
                }
                if (item && indentOf(current) < contentIndent) break;
                const body = items[items.length - 1];
                if (isBlank(current)) {
                    let next = i + 1;
                    while (next < lines.length && isBlank(lines[next])) next++;
                    if (next >= lines.length) break;
                    const following = LIST.exec(lines[next]);
                    const sameList =
                        following &&
                        indentOf(lines[next]) < contentIndent &&
                        (following[3] !== undefined) === ordered;
                    if (indentOf(lines[next]) >= contentIndent) body.push("");
                    else if (!sameList) break;
                    i = next;
                    continue;
                }
                if (indentOf(current) >= contentIndent) {
                    body.push(current.slice(contentIndent));
                    i++;
                    continue;
                }
                // A lazy continuation line, unless it starts another block.
                if (startsBlock(lines, i) || isBlank(body[body.length - 1]))
                    break;
                body.push(current.trim());
                i++;
            }
            blocks.push({
                type: "list",
                ordered,
                start: ordered ? Number(list[3]) : 1,
                items: items.map((body) => parseBlocks(body, depth + 1)),
            });
            continue;
        }

        const paragraph: Inline[][] = [];
        while (i < lines.length && !isBlank(lines[i])) {
            if (paragraph.length > 0 && startsBlock(lines, i)) break;
            paragraph.push(parseInline(lines[i].trim()));
            i++;
        }
        blocks.push({ type: "paragraph", lines: paragraph });
    }
    return blocks;
}

export function parseMarkdown(text: string): Block[] {
    const lines = text
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) =>
            line.replace(/^\t+/, (tabs) => "    ".repeat(tabs.length)),
        );
    return parseBlocks(lines, 0);
}

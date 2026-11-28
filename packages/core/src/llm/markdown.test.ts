import { describe, expect, test } from "bun:test";
import { parseInline, parseMarkdown } from "./markdown";

describe("parseInline", () => {
    test("plain text stays one text node", () => {
        expect(parseInline("Nivel 1 y 2")).toEqual([
            { type: "text", text: "Nivel 1 y 2" },
        ]);
    });

    test("strong, emphasis, code and strikethrough", () => {
        expect(
            parseInline("**Nivel 1:** sube la *Q*, usa `Q + E` y ~~no~~"),
        ).toEqual([
            { type: "strong", children: [{ type: "text", text: "Nivel 1:" }] },
            { type: "text", text: " sube la " },
            { type: "em", children: [{ type: "text", text: "Q" }] },
            { type: "text", text: ", usa " },
            { type: "code", text: "Q + E" },
            { type: "text", text: " y " },
            { type: "del", children: [{ type: "text", text: "no" }] },
        ]);
    });

    test("underscore emphasis only at word boundaries", () => {
        expect(
            parseInline("__fuerte__ y _suave_ pero snake_case_name"),
        ).toEqual([
            {
                type: "strong",
                children: [{ type: "text", text: "fuerte" }],
            },
            { type: "text", text: " y " },
            { type: "em", children: [{ type: "text", text: "suave" }] },
            { type: "text", text: " pero snake_case_name" },
        ]);
    });

    test("nested emphasis inside strong", () => {
        expect(parseInline("**muy *rápido***")).toEqual([
            {
                type: "strong",
                children: [
                    { type: "text", text: "muy " },
                    {
                        type: "em",
                        children: [{ type: "text", text: "rápido" }],
                    },
                ],
            },
        ]);
    });

    test("an unclosed marker is literal text", () => {
        expect(parseInline("2 * 3 = 6 y **sin cerrar")).toEqual([
            { type: "text", text: "2 * 3 = 6 y **sin cerrar" },
        ]);
    });

    test("backslash escapes a marker", () => {
        expect(parseInline("\\*no\\* es cursiva")).toEqual([
            { type: "text", text: "*no* es cursiva" },
        ]);
    });

    test("code spans keep markers literal", () => {
        expect(parseInline("`**x**`")).toEqual([
            { type: "code", text: "**x**" },
        ]);
    });

    test("a double-backtick code span hides markers from an outer emphasis", () => {
        expect(parseInline("*a ``x*y`` b*")).toEqual([
            {
                type: "em",
                children: [
                    { type: "text", text: "a " },
                    { type: "code", text: "x*y" },
                    { type: "text", text: " b" },
                ],
            },
        ]);
    });

    test("a link keeps its label and url, never raw HTML", () => {
        expect(
            parseInline('ver [la guía](https://x.y/z) <b onclick="x">b</b>'),
        ).toEqual([
            { type: "text", text: "ver " },
            {
                type: "link",
                url: "https://x.y/z",
                children: [{ type: "text", text: "la guía" }],
            },
            { type: "text", text: ' <b onclick="x">b</b>' },
        ]);
    });
});

describe("parseMarkdown", () => {
    test("empty input gives no blocks", () => {
        expect(parseMarkdown("")).toEqual([]);
        expect(parseMarkdown("\n  \n")).toEqual([]);
    });

    test("headings of every level and a trailing hash run", () => {
        expect(parseMarkdown("## Niveles 1-3\n###### Fin ##")).toEqual([
            {
                type: "heading",
                level: 2,
                children: [{ type: "text", text: "Niveles 1-3" }],
            },
            {
                type: "heading",
                level: 6,
                children: [{ type: "text", text: "Fin" }],
            },
        ]);
    });

    test("a hash without a space is a paragraph", () => {
        expect(parseMarkdown("#hashtag")).toEqual([
            {
                type: "paragraph",
                lines: [[{ type: "text", text: "#hashtag" }]],
            },
        ]);
    });

    test("paragraph lines keep their breaks; a blank line splits paragraphs", () => {
        expect(parseMarkdown("uno\ndos\n\ntres")).toEqual([
            {
                type: "paragraph",
                lines: [
                    [{ type: "text", text: "uno" }],
                    [{ type: "text", text: "dos" }],
                ],
            },
            { type: "paragraph", lines: [[{ type: "text", text: "tres" }]] },
        ]);
    });

    test("unordered list with inline marks", () => {
        expect(parseMarkdown("- **Nivel 1:** Q\n* Nivel 2\n+ Nivel 3")).toEqual(
            [
                {
                    type: "list",
                    ordered: false,
                    start: 1,
                    items: [
                        [
                            {
                                type: "paragraph",
                                lines: [
                                    [
                                        {
                                            type: "strong",
                                            children: [
                                                {
                                                    type: "text",
                                                    text: "Nivel 1:",
                                                },
                                            ],
                                        },
                                        { type: "text", text: " Q" },
                                    ],
                                ],
                            },
                        ],
                        [
                            {
                                type: "paragraph",
                                lines: [[{ type: "text", text: "Nivel 2" }]],
                            },
                        ],
                        [
                            {
                                type: "paragraph",
                                lines: [[{ type: "text", text: "Nivel 3" }]],
                            },
                        ],
                    ],
                },
            ],
        );
    });

    test("ordered list keeps its start and a nested list", () => {
        expect(parseMarkdown("3. tres\n   - sub\n4) cuatro")).toEqual([
            {
                type: "list",
                ordered: true,
                start: 3,
                items: [
                    [
                        {
                            type: "paragraph",
                            lines: [[{ type: "text", text: "tres" }]],
                        },
                        {
                            type: "list",
                            ordered: false,
                            start: 1,
                            items: [
                                [
                                    {
                                        type: "paragraph",
                                        lines: [
                                            [{ type: "text", text: "sub" }],
                                        ],
                                    },
                                ],
                            ],
                        },
                    ],
                    [
                        {
                            type: "paragraph",
                            lines: [[{ type: "text", text: "cuatro" }]],
                        },
                    ],
                ],
            },
        ]);
    });

    test("a blank line between items keeps one list; a paragraph after ends it", () => {
        const blocks = parseMarkdown("1. uno\n\n2. dos\n\nfin");
        expect(blocks.map((b) => b.type)).toEqual(["list", "paragraph"]);
        expect(blocks[0]).toMatchObject({ ordered: true, items: [{}, {}] });
    });

    test("a list right after a paragraph line starts a list", () => {
        expect(parseMarkdown("Consejos:\n- uno").map((b) => b.type)).toEqual([
            "paragraph",
            "list",
        ]);
    });

    test("fenced code keeps its text verbatim, closed or not", () => {
        expect(parseMarkdown("```ts\n**a**\n  b\n```\nfin")).toEqual([
            { type: "code", text: "**a**\n  b" },
            { type: "paragraph", lines: [[{ type: "text", text: "fin" }]] },
        ]);
        expect(parseMarkdown("```\nabierto")).toEqual([
            { type: "code", text: "abierto" },
        ]);
    });

    test("block quote holds parsed blocks", () => {
        expect(parseMarkdown("> **ojo**\n> sigue")).toEqual([
            {
                type: "quote",
                children: [
                    {
                        type: "paragraph",
                        lines: [
                            [
                                {
                                    type: "strong",
                                    children: [{ type: "text", text: "ojo" }],
                                },
                            ],
                            [{ type: "text", text: "sigue" }],
                        ],
                    },
                ],
            },
        ]);
    });

    test("thematic break", () => {
        expect(parseMarkdown("a\n\n---\n\nb").map((b) => b.type)).toEqual([
            "paragraph",
            "rule",
            "paragraph",
        ]);
    });

    test("table with header, alignment row and ragged rows", () => {
        expect(
            parseMarkdown(
                "| Fase | Consejo |\n| --- | :---: |\n| Nivel 1 | **Q** primero |\n| Regreso |",
            ),
        ).toEqual([
            {
                type: "table",
                header: [
                    [{ type: "text", text: "Fase" }],
                    [{ type: "text", text: "Consejo" }],
                ],
                rows: [
                    [
                        [{ type: "text", text: "Nivel 1" }],
                        [
                            {
                                type: "strong",
                                children: [{ type: "text", text: "Q" }],
                            },
                            { type: "text", text: " primero" },
                        ],
                    ],
                    [[{ type: "text", text: "Regreso" }], []],
                ],
            },
        ]);
    });

    test("a pipe line without an alignment row is a paragraph", () => {
        expect(parseMarkdown("a | b").map((b) => b.type)).toEqual([
            "paragraph",
        ]);
    });

    test("an escaped pipe stays inside its table cell", () => {
        expect(parseMarkdown("| a \\| b | c |\n| --- | --- |")).toEqual([
            {
                type: "table",
                header: [
                    [{ type: "text", text: "a | b" }],
                    [{ type: "text", text: "c" }],
                ],
                rows: [],
            },
        ]);
    });

    test("nesting deeper than the limit ends as text and terminates", () => {
        const blocks = parseMarkdown(">".repeat(50) + " fondo");
        let depth = 0;
        let node = blocks[0];
        while (node?.type === "quote") {
            depth++;
            node = node.children[0];
        }
        expect(depth).toBe(8);
        expect(node).toEqual({
            type: "paragraph",
            lines: [[{ type: "text", text: ">".repeat(42) + " fondo" }]],
        });
        const nested = parseInline("*".repeat(40) + "x" + "*".repeat(40));
        expect(nested.length).toBeGreaterThan(0);
    });

    test("CRLF input parses like LF", () => {
        expect(parseMarkdown("## T\r\n- a\r\n")).toEqual(
            parseMarkdown("## T\n- a\n"),
        );
    });
});

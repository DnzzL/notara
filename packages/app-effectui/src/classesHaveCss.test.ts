import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { compile } from "tailwindcss";
import { expect, it } from "vitest";
import { looks } from "./ui/looks.ts";
import { modalLooks, sheetLooks } from "./ui/modal.ts";
import { coreClass, VARIANTS } from "./ui/recipe.ts";

// A class passed to `.class(...)` with no CSS rule fails silently: the element
// renders unstyled. This scans the sources for every such class and checks it
// resolves to a rule in the hand-written CSS or to a Tailwind utility that the
// app's own theme can generate.
const src = new URL("./", import.meta.url).pathname;
const require = createRequire(import.meta.url);
const read = (path: string) => readFileSync(path, "utf8");

/**
 * Hook classes with no rule. Ported as they are: the old front puts the same
 * class on the same element and has no rule for it either (the `db-cell` and
 * `record-panel-prop-value` ones are also JS lookups for the popover anchor).
 */
const ALLOWED = new Set([
	"backlinks-list",
	"backlink-page-title",
	"backlink-snippet",
	"block-divider",
	"block-image",
	"block-image-placeholder",
	"import-drop-zone",
	"import-drop-prompt",
	"import-drop-icon",
	"import-file-selected",
	"import-file-icon",
	"import-file-name",
	"import-file-size",
	"import-file-remove",
	"record-panel-prop-value",
	"db-cell",
]);

const sourceFiles = (dir: string): string[] =>
	readdirSync(src + dir)
		.filter((f) => f.endsWith(".ts") && !/\.(test|d)\.ts$/.test(f))
		.map((f) => dir + f);

const sources = [...sourceFiles(""), ...sourceFiles("ui/")].map((file) => ({
	file,
	text: read(src + file),
}));

/** Every class the kit can hand out: the named looks, the modal frames, the button recipe. */
const kitClasses = (): string[] => {
	const variants = ["primary", "secondary", "ghost", "danger"] as const;
	const sizes = ["sm", "md", "lg"] as const;
	return [
		...Object.values(looks).flatMap((table) =>
			Object.values(table).flatMap((look) =>
				typeof look === "string" ? [look] : [look.off, look.on],
			),
		),
		...Object.values(modalLooks).flatMap((frame) => Object.values(frame)),
		...Object.values(sheetLooks),
		...variants.flatMap((variant) =>
			sizes.flatMap((size) =>
				[false, true].flatMap((icon) => [
					coreClass({ variant, size, icon }),
					coreClass({ variant, size, icon, full: true }),
				]),
			),
		),
	];
};

/**
 * The string literals passed straight to `.class(...)`, split into class
 * tokens. Strings nested in another call (`ui.badge("dot")`) are that call's
 * arguments, not classes; a token cut off by `${...}` is dynamic and skipped.
 */
const used = (): Map<string, Set<string>> => {
	const found = new Map<string, Set<string>>();
	const add = (file: string, literal: string) => {
		for (const token of literal.split(/\s+/).filter(Boolean)) {
			found.set(token, (found.get(token) ?? new Set()).add(file));
		}
	};
	for (const { file, text } of sources) {
		for (
			let at = text.indexOf(".class(");
			at >= 0;
			at = text.indexOf(".class(", at + 1)
		) {
			let depth = 1;
			for (let i = at + 7; depth > 0 && i < text.length; i++) {
				const c = text[i];
				if (c === "(") depth++;
				else if (c === ")") depth--;
				else if (c === '"' && depth === 1) {
					// `x === "prev"` compares, it does not name a class.
					if (/[!=]==\s*$/.test(text.slice(at, i))) {
						i = text.indexOf('"', i + 1);
						continue;
					}
					const end = text.indexOf('"', i + 1);
					add(file, text.slice(i + 1, end));
					i = end;
				} else if (c === "`" && depth === 1) {
					let literal = "";
					for (i++; text[i] !== "`"; i++) {
						if (text[i] === "$" && text[i + 1] === "{") {
							let braces = 0;
							for (i++; ; i++) {
								if (text[i] === "{") braces++;
								if (text[i] === "}" && --braces === 0) break;
							}
							literal = `${literal.replace(/\S*$/, "")} `;
						} else literal += text[i];
					}
					add(file, literal);
				}
			}
		}
	}
	for (const literal of kitClasses()) add("ui/", literal);
	return found;
};

// A selector spells `text-[13px]` as `text-\[13px\]`.
const hasRule = (css: string, token: string) => {
	const selector = `.${token.replace(/[^\w-]/g, "\\$&")}`;
	for (
		let at = css.indexOf(selector);
		at >= 0;
		at = css.indexOf(selector, at + 1)
	) {
		if (!/[\w-]/.test(css[at + selector.length] ?? "")) return true;
	}
	return false;
};

const orphans = async () => {
	const tokens = used();
	const stylesheet = `${src}styles.css`;
	const authored = [
		stylesheet,
		`${src}public.css`,
		resolve(src, "../../app/src/styles.css"),
	]
		.map(read)
		.join("\n");
	const tailwind = await compile(read(stylesheet), {
		base: dirname(stylesheet),
		loadStylesheet: async (id, base) => {
			const path = id.startsWith(".") ? resolve(base, id) : require.resolve(id);
			return { path, base: dirname(path), content: read(path) };
		},
	});
	const generated = tailwind.build([...tokens.keys()]);
	return [...tokens]
		.filter(
			([t]) =>
				!ALLOWED.has(t) && !hasRule(authored, t) && !hasRule(generated, t),
		)
		.map(([t, files]) => `${t}  (${[...files].join(", ")})`);
};

it("every class passed to .class() has a CSS rule", async () => {
	expect(await orphans()).toEqual([]);
});

/**
 * A raw `<button>`, `<input>`, `<textarea>`, `<select>` or `<dialog>` skips the kit, so
 * its classes escape the design system. Only src/ui may build them; a screen
 * that must, goes here with its reason.
 */
const RAW_ALLOWED: Record<string, string> = {};

it("no screen builds a button, a form field or a dialog outside the kit", () => {
	const raw = sourceFiles("")
		.filter((file) => !(file in RAW_ALLOWED))
		.filter((file) =>
			/\bh\.(button|input|textarea|select|dialog)\b/.test(read(src + file)),
		);
	expect(raw).toEqual([]);
});

/** Index just past the `)` that closes the `(` at `open`; strings are skipped. */
const closeOf = (text: string, open: number) => {
	let depth = 0;
	for (let i = open; i < text.length; i++) {
		const c = text[i];
		if (c === '"' || c === "'" || c === "`") {
			for (i++; i < text.length && text[i] !== c; i++)
				if (text[i] === "\\") i++;
		} else if (c === "(") depth++;
		else if (c === ")" && --depth === 0) return i + 1;
	}
	return text.length;
};

/**
 * `kit.button(h, props).class("…")` would hand a screen back the free class
 * string the kit exists to remove. The chain after a `kit.*(…)` call may carry
 * `.attr`, `.on`, `.children`, never `.class`. A screen that must goes here
 * with its reason.
 */
const CLASS_AFTER_KIT_ALLOWED: Record<string, string> = {};

/** The lines of the `.class(` calls chained after the call whose `(` opens at `open`. */
const classChained = (text: string, open: number) => {
	const hits: number[] = [];
	let at = closeOf(text, open);
	for (let m = /^\s*\.(\w+)\(/.exec(text.slice(at)); m; ) {
		if (m[1] === "class") hits.push(text.slice(0, at).split("\n").length);
		at = closeOf(text, at + m[0].length - 1);
		m = /^\s*\.(\w+)\(/.exec(text.slice(at));
	}
	return hits;
};

/**
 * The `.class(` calls that reach a kit component, as `file:line`: chained
 * straight onto `kit.*(…)`, onto a const assigned from `kit.*(…)`, or onto a
 * call of a const arrow that returns `kit.*(…)`.
 */
const classAfterKit = (file: string, text: string) => {
	const hits: number[] = [];
	for (const call of text.matchAll(/\bkit\s*\.\w+\(/g))
		hits.push(...classChained(text, call.index + call[0].length - 1));
	for (const bound of text.matchAll(
		/\b(?:const|let)\s+(\w+)\s*=\s*kit\s*\.\w+\(/g,
	))
		for (const use of text.matchAll(
			new RegExp(`\\b${bound[1]}\\s*\\.class\\(`, "g"),
		))
			hits.push(text.slice(0, use.index).split("\n").length);
	for (const make of text.matchAll(
		/\bconst\s+(\w+)\s*=\s*\([^()]*\)\s*=>\s*kit\s*\.\w+\(/g,
	))
		for (const use of text.matchAll(new RegExp(`\\b${make[1]}\\(`, "g")))
			hits.push(...classChained(text, use.index + use[0].length - 1));
	return [...new Set(hits)]
		.sort((a, b) => a - b)
		.map((line) => `${file}:${line}`);
};

it("no screen chains .class() onto a kit component", () => {
	const hits = sources
		.filter(({ file }) => !(file in CLASS_AFTER_KIT_ALLOWED))
		.flatMap(({ file, text }) => classAfterKit(file, text));
	expect(hits).toEqual([]);
});

it("the class-after-kit guard sees a broken screen", () => {
	const broken = `kit.button(h, { variant: "primary" })\n\t.attr("x", "(")\n\t.class("bg-red-500")`;
	expect(classAfterKit("Broken.ts", broken)).toEqual(["Broken.ts:2"]);
	expect(
		classAfterKit(
			"Ok.ts",
			`kit.button(h, { look: "a" }).children(h.div.class("x"))`,
		),
	).toEqual([]);
	const bound = `const input = kit.input(h).attr("a", "b");\nreturn input.class("x");`;
	expect(classAfterKit("Bound.ts", bound)).toEqual(["Bound.ts:2"]);
	const made = `const item = (m: M) =>\n\tkit.menuItem(h, { look: "a" }).on("click", m);\nitem(m).class("x");`;
	expect(classAfterKit("Made.ts", made)).toEqual(["Made.ts:3"]);
});

/**
 * A look that wants a button variant derives from it (`ghostOwn`), so editing
 * the recipe moves it. A string literal in looks.ts carrying all of a
 * variant's classes but one is a hand copy that would silently stay behind.
 */
const copiesOfVariant = (file: string, text: string) =>
	[...text.matchAll(/"([^"\n]+)"/g)].flatMap(([, literal]) => {
		const tokens = new Set(literal.split(/\s+/));
		return Object.entries(VARIANTS)
			.filter(([, variant]) => {
				const want = variant.split(" ");
				// Its background and border name it; the rest may be merged away.
				return (
					want.slice(0, 2).every((t) => tokens.has(t)) &&
					want.filter((t) => tokens.has(t)).length >= want.length - 1
				);
			})
			.map(([name]) => `${file}: ${name} copied in "${literal.slice(0, 40)}…"`);
	});

it("no look holds a hand copy of a button variant", () => {
	expect(copiesOfVariant("ui/looks.ts", read(`${src}ui/looks.ts`))).toEqual([]);
});

it("the variant-copy guard sees a hand copy", () => {
	const copy = `own("bg-transparent border-transparent hover:bg-surface-3 text-text-3 w-7")`;
	expect(copiesOfVariant("Copy.ts", copy)).toHaveLength(1);
	expect(copiesOfVariant("Ok.ts", `ghostOwn("w-7 h-7")`)).toEqual([]);
});

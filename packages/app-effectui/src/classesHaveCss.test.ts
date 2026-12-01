import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { compile } from "tailwindcss";
import { expect, it } from "vitest";
import { looks } from "./ui/looks.ts";
import { modalLooks } from "./ui/modal.ts";
import { coreClass } from "./ui/recipe.ts";

// A class passed to `.class(...)` with no CSS rule fails silently: the element
// renders unstyled. This scans the sources for every such class and checks it
// resolves to a rule in the hand-written CSS or to a Tailwind utility that the
// app's own theme can generate.
const src = new URL("./", import.meta.url).pathname;
const require = createRequire(import.meta.url);
const read = (path: string) => readFileSync(path, "utf8");

/**
 * Hook classes with no rule. Ported as they are: packages/app puts the same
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
 * tokens. Strings nested in another call (`ui.field("sm")`) are that call's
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
 * A raw `<button>`, `<input>`, `<textarea>` or `<select>` skips the kit, so
 * its classes escape the design system. Only src/ui may build them; a screen
 * that must, goes here with its reason.
 */
const RAW_ALLOWED: Record<string, string> = {};

it("no screen builds a button or a form field outside the kit", () => {
	const raw = sourceFiles("")
		.filter((file) => !(file in RAW_ALLOWED))
		.filter((file) =>
			/\bh\.(button|input|textarea|select)\b/.test(read(src + file)),
		);
	expect(raw).toEqual([]);
});

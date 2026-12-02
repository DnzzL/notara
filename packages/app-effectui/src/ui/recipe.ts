import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";

/** The button recipe. Moved here from the old front's ui/buttonStyles.ts. */
const BASE =
	"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer leading-none whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11";

export const VARIANTS = {
	ghost:
		"bg-transparent border-transparent text-text-3 hover:bg-surface-3 hover:text-text",
	secondary:
		"bg-surface border-border-mid text-text-2 hover:bg-text hover:border-text hover:text-bg",
	primary: "bg-accent border-accent text-white hover:bg-text hover:border-text",
	danger:
		"bg-danger-dim border-danger-mid text-danger hover:bg-danger hover:border-danger hover:text-white",
} as const;

export const recipe = cva(BASE, {
	variants: {
		variant: VARIANTS,
		size: {
			sm: "py-[5px] px-[11px] text-[12.5px]",
			md: "py-2 px-[15px] text-[13.5px]",
			lg: "py-2.5 px-5 text-sm",
		},
		icon: {
			true: "justify-center aspect-square p-0 pointer-coarse:min-w-11",
			false: "",
		},
	},
	compoundVariants: [
		{ icon: true, size: "sm", class: "w-7 h-7 text-sm" },
		{ icon: true, size: "md", class: "w-8 h-8 text-base" },
		{ icon: true, size: "lg", class: "w-[38px] h-[38px] text-lg" },
	],
	defaultVariants: { variant: "secondary", size: "md", icon: false },
});

export type Variant = "primary" | "secondary" | "ghost" | "danger";
export type Size = "sm" | "md" | "lg";

/** The shared button, as a variant of the recipe. */
export type Core = {
	readonly variant?: Variant;
	/** `md` unless said, as the recipe it comes from. */
	readonly size?: Size;
	/** A square icon button. */
	readonly icon?: boolean;
	/** Fills the width of its container. */
	readonly full?: boolean;
};

/** tailwind-merge drops `leading-none` next to a `text-[…]` size, as the app's `buttonClass` did. */
export const coreClass = ({ variant, size = "md", icon, full }: Core) =>
	twMerge(
		recipe({ variant, size, icon: icon ?? false }),
		full === true && "w-full",
	);

/** A core button plus classes of a screen's own, appended unmerged as the screens did. */
export const core = (props: Core, extra: string) =>
	`${coreClass(props)} ${extra}`;

/** The recipe's base plus a screen's own classes, merged as `coreClass` merges a variant. */
export const own = (classes: string) => twMerge(BASE, classes);

/** The same, unmerged: keeps `leading-none` beside a `text-[…]` size, as two screens had it. */
export const onBase = (classes: string) => `${BASE} ${classes}`;

/** A look built on the ghost variant: the base, the variant, then the look's own classes, merged. */
export const ghostOwn = (extra: string) => own(`${VARIANTS.ghost} ${extra}`);

/** The same, unmerged against the base: keeps `leading-none` beside a `text-[…]` size. */
export const ghostOnBase = (extra: string) =>
	`${BASE} ${twMerge(VARIANTS.ghost, extra)}`;

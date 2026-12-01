import { cva } from "class-variance-authority";
import { cn } from "./cn.js";

/** The button recipe, free of React so other front ends can reuse the same classes. */
export const button = cva(
	"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer leading-none whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11",
	{
		variants: {
			variant: {
				ghost:
					"bg-transparent border-transparent text-text-3 hover:bg-surface-3 hover:text-text",
				secondary:
					"bg-surface border-border-mid text-text-2 hover:bg-text hover:border-text hover:text-bg",
				primary:
					"bg-accent border-accent text-white hover:bg-text hover:border-text",
				danger:
					"bg-danger-dim border-danger-mid text-danger hover:bg-danger hover:border-danger hover:text-white",
			},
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
	},
);

/** What `Button` renders, class-merged: tailwind-merge drops `leading-none` next to a `text-[…]` size. */
export const buttonClass = (props?: Parameters<typeof button>[0]) =>
	cn(button(props));

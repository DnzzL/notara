import type { VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { button } from "./buttonStyles.js";
import { cn } from "./cn.js";

export type ButtonVariant = "ghost" | "secondary" | "primary" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
	extends ButtonHTMLAttributes<HTMLButtonElement>,
		VariantProps<typeof button> {
	children: ReactNode;
	/** Popovers anchor to their trigger, so a shared button has to forward this. */
	ref?: Ref<HTMLButtonElement>;
}

export function Button({
	variant = "secondary",
	size = "md",
	className,
	children,
	ref,
	...props
}: ButtonProps) {
	return (
		<button
			ref={ref}
			className={cn(button({ variant, size, icon: false }), className)}
			{...props}
		>
			{children}
		</button>
	);
}

/** Icon-only button — square, no label. Same variants/sizes as Button. */
export function IconButton({
	variant = "ghost",
	size = "sm",
	className,
	children,
	ref,
	...props
}: ButtonProps) {
	return (
		<button
			ref={ref}
			className={cn(button({ variant, size, icon: true }), className)}
			{...props}
		>
			{children}
		</button>
	);
}

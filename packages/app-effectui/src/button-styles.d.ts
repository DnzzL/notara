// Types for packages/app's buttonStyles.ts (the button recipe lives there, once).
export function buttonClass(props?: {
	variant?: "ghost" | "secondary" | "primary" | "danger" | null;
	size?: "sm" | "md" | "lg" | null;
	icon?: boolean | null;
}): string;

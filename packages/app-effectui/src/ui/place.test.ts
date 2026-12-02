import { describe, expect, it } from "vitest";
import { EDGE, fitShift } from "./place.ts";

const view = { w: 1440, h: 900 };
const size = { w: 220, h: 178 };

describe("fitShift", () => {
	it("leaves a panel that fits where it is", () => {
		expect(fitShift({ x: 100, y: 100 }, size, view)).toEqual({ dx: 0, dy: 0 });
	});
	it("pulls a panel back from the bottom and right edges", () => {
		const { dx, dy } = fitShift({ x: 1420, y: 880 }, size, view);
		expect(1420 + dx + size.w).toBe(view.w - EDGE);
		expect(880 + dy + size.h).toBe(view.h - EDGE);
	});
	it("pushes a panel in from the top and left edges", () => {
		expect(fitShift({ x: -30, y: -5 }, size, view)).toEqual({
			dx: 30 + EDGE,
			dy: 5 + EDGE,
		});
	});
	it("fits the 390x844 phone viewport too", () => {
		const phone = { w: 390, h: 844 };
		const { dx, dy } = fitShift({ x: 380, y: 840 }, size, phone);
		expect(380 + dx + size.w).toBe(phone.w - EDGE);
		expect(840 + dy + size.h).toBe(phone.h - EDGE);
	});
	it("keeps the top-left in view when the panel is larger than the viewport", () => {
		const { dx, dy } = fitShift(
			{ x: 50, y: 50 },
			{ w: 500, h: 1000 },
			{
				w: 400,
				h: 800,
			},
		);
		expect(50 + dx).toBe(EDGE);
		expect(50 + dy).toBe(EDGE);
	});
});

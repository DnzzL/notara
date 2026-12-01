import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	CopyInviteLink,
	InviteByEmail,
	MembersMessage,
	MembersPanelNoDeps,
	RegenerateInviteLink,
	RemoveMember,
} from "./MembersPanel.ts";
import { SessionProvider } from "./SessionProvider.ts";

const owner = {
	id: "w1",
	name: "Acme",
	slug: "acme",
	role: "owner" as const,
	inviteToken: "tok1",
};
const props = { workspace: owner, origin: "https://notara.test" };
const members = [
	{ userId: "u1", name: "Ada", email: "ada@x.io", role: "owner" as const },
	{ userId: "u2", name: "Grace", email: "grace@x.io", role: "member" as const },
];

describe("MembersPanel", () => {
	it.effect("owner can remove another member, never themselves", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(MembersPanelNoDeps, props);
			scene
				.shared(SessionProvider, { userId: "u1" })
				.loaded("members", members)
				.expect(HtmlLocator.role("button", { name: "Remove Ada" }))
				.toBeAbsent()
				.click(HtmlLocator.role("button", { name: "Remove Grace" }))
				.expectExact(RemoveMember.make({ workspaceId: "w1", userId: "u2" }))
				.resolve(RemoveMember, MembersMessage.SucceededRemove());
		}),
	);

	it.effect("a plain member sees the list, not the invite tools", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(MembersPanelNoDeps, {
				...props,
				workspace: { ...owner, role: "member" as const },
			});
			scene
				.shared(SessionProvider, { userId: "u2" })
				.loaded("members", members)
				.expect(Locator.text("Grace"))
				.toExist()
				.expect(HtmlLocator.label("Invite link"))
				.toBeAbsent()
				.expect(HtmlLocator.role("button", { name: "Remove Grace" }))
				.toBeAbsent();
		}),
	);

	it.effect("invites by email, then shows Sent!", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(MembersPanelNoDeps, props);
			scene
				.shared(SessionProvider, { userId: "u1" })
				.loaded("members", members)
				.type(HtmlLocator.label("Email to invite"), "new@x.io")
				.submit(HtmlLocator.role("form", { name: "Invite by email" }))
				.expectExact(
					InviteByEmail.make({ workspaceId: "w1", email: "new@x.io" }),
				)
				.resolve(InviteByEmail, MembersMessage.SucceededInvite())
				.expect(HtmlLocator.role("button", { name: "Sent!" }))
				.toExist();
		}),
	);

	it.effect(
		"regenerating replaces the shared link; copy sends the new one",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(MembersPanelNoDeps, props);
				scene
					.shared(SessionProvider, { userId: "u1" })
					.loaded("members", members)
					.expect(HtmlLocator.label("Invite link"))
					.toHaveValue("https://notara.test/join/tok1")
					.click(HtmlLocator.role("button", { name: "Regenerate" }))
					.resolve(
						RegenerateInviteLink,
						MembersMessage.SucceededRegenerate({ token: "tok2" }),
					)
					.expect(HtmlLocator.label("Invite link"))
					.toHaveValue("https://notara.test/join/tok2")
					.click(HtmlLocator.role("button", { name: "Copy" }))
					.expectExact(
						CopyInviteLink.make({ url: "https://notara.test/join/tok2" }),
					)
					.resolve(CopyInviteLink, MembersMessage.FailedAction({ error: "x" }));
			}),
	);
});

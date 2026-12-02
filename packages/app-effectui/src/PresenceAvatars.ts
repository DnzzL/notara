import { Effect, Queue, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Query } from "effect/ui";
import { Html } from "effect/ui/html";
import { CurrentUser } from "./adminQueries.ts";

export const Collaborator = Schema.Struct({
	userId: Schema.String,
	name: Schema.String,
});
export type Collaborator = typeof Collaborator.Type;

const MAX_SHOWN = 4;

export const initials = (name: string) =>
	name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((s) => s[0]?.toUpperCase())
		.join("");

const colorFromId = (id: string) => {
	let h = 0;
	for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
	return `hsl(${h % 360} 60% 55%)`;
};

/** Who is on a page, from its props. */
export const PresenceAvatars = Html.component({
	name: "PresenceAvatars",
	props: Schema.Struct({ others: Schema.Array(Collaborator) }),
	model: Schema.Null,
	message: Schema.Never,
}).make({
	init: () => null,
	update: ($) => $.model,
	view: (h) => {
		const { others } = h.props;
		// Nobody else: no box at all, so the header row keeps the old front's gaps.
		if (others.length === 0) return h.span.class("hidden");
		return h.div
			.class("presence-avatars")
			.attr(
				"aria-label",
				`${others.length} other collaborator${others.length === 1 ? "" : "s"} here`,
			)
			.children(
				others.slice(0, MAX_SHOWN).map((u) =>
					h.span
						.key(u.userId)
						.class("presence-avatar")
						.attr("title", u.name)
						.style({ background: colorFromId(u.userId) })
						.children(initials(u.name)),
				),
				others.length > MAX_SHOWN &&
					h.span
						.class("presence-avatar presence-avatar--overflow")
						.attr("title", `${others.length - MAX_SHOWN} more`)
						.children(`+${others.length - MAX_SHOWN}`),
			);
	},
});

const HEARTBEAT_INTERVAL = "5 seconds";

const post = (path: string, body: unknown, keepalive = false) =>
	fetch(path, {
		method: "POST",
		credentials: "same-origin",
		keepalive,
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	}).then(
		() => undefined,
		// A lost heartbeat is retried by the next one; a lost leave is
		// covered by the server's presence TTL.
		() => undefined,
	);

const PresenceChanged = Schema.fromJsonString(
	Schema.Struct({ users: Schema.Array(Collaborator) }),
);
const decodeChanged = Schema.decodeUnknownOption(PresenceChanged);

/**
 * Everyone on a page, self included, as the old front's presenceConnection
 * gets it: heartbeats out every 5s, the SSE `presence.changed` events in, and
 * a leave when nobody watches the page any more (or the tab goes away).
 * Block edits on the same stream are left to the editor (NO-5).
 */
export class PagePeople extends Query.StreamService<PagePeople>()(
	"notara/PagePeople",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: Schema.Array(Collaborator),
		idleTimeToLive: 0,
	},
) {
	static readonly layer = this.toLayer(({ workspaceId, pageId }) =>
		Stream.callback<ReadonlyArray<Collaborator>>((queue) =>
			Effect.gen(function* () {
				const at = { workspaceId, pageId };
				let left = false;
				const leave = () => {
					if (left) return;
					left = true;
					void post("/api/presence/leave", at, true);
				};
				const heartbeat = () => {
					if (!left)
						void post("/api/presence/heartbeat", {
							...at,
							focusedBlockId: null,
						});
				};
				const source = yield* Effect.acquireRelease(
					Effect.sync(
						() =>
							new EventSource(
								`/api/presence/stream?workspaceId=${encodeURIComponent(workspaceId)}&pageId=${encodeURIComponent(pageId)}`,
								{ withCredentials: true },
							),
					),
					(es) => Effect.sync(() => es.close()),
				);
				source.addEventListener("presence.changed", (ev) => {
					const event = decodeChanged((ev as MessageEvent).data);
					if (event._tag === "Some")
						Queue.offerUnsafe(queue, event.value.users);
				});
				// Closing the tab skips every finalizer; a page kept in the
				// back/forward cache must not leave.
				const onPageHide = (e: PageTransitionEvent) => {
					if (!e.persisted) leave();
				};
				yield* Effect.acquireRelease(
					Effect.sync(() => window.addEventListener("pagehide", onPageHide)),
					() =>
						Effect.sync(() => {
							window.removeEventListener("pagehide", onPageHide);
							leave();
						}),
				);
				heartbeat();
				yield* Effect.sync(heartbeat).pipe(
					Effect.delay(HEARTBEAT_INTERVAL),
					Effect.forever,
					Effect.forkScoped,
				);
			}),
		),
	);
}

/** Everyone on the page but the viewer. */
export const othersOf = (
	people: ReadonlyArray<Collaborator>,
	me: string | null,
) => people.filter((p) => p.userId !== me);

/** The page's presence avatars, fed live; the viewer is left out. */
export const PagePresenceNoDeps = Html.component({
	name: "PagePresence",
	props: Schema.Struct({ workspaceId: Schema.String, pageId: Schema.String }),
	model: Schema.Null,
	message: Schema.Never,
	queries: {
		people: {
			query: PagePeople,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.pageId,
			}),
		},
		me: { query: CurrentUser, args: () => ({}) },
	},
}).make({
	init: () => null,
	update: ($) => $.model,
	view: (h) => {
		const me = AsyncResult.isSuccess(h.queries.me) ? h.queries.me.value : null;
		const people = AsyncResult.isSuccess(h.queries.people)
			? h.queries.people.value
			: [];
		return PresenceAvatars(h, {
			props: { others: othersOf(people, me) },
		});
	},
});

export const PagePresence = PagePresenceNoDeps.pipe(
	Component.provide([PagePeople.layer, CurrentUser.layer]),
);

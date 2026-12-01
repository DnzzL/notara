import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { CurrentUser } from "./adminQueries.ts";

// Shared state for everything below the signed-in gate: who is looking. Panels
// read it to hide "remove" on the viewer's own row, instead of each fetching
// the session or taking it through every layer of props.
export const SessionMessage = UiSchema.TaggedEnum({
	LoadedUser: { userId: Schema.NullOr(Schema.String) },
});

const Session = Schema.Struct({ userId: Schema.NullOr(Schema.String) });

export const SessionProvider = Html.component({
	name: "SessionProvider",
	model: Session,
	message: SessionMessage,
	shares: { value: ({ model }) => ({ userId: model.userId }), schema: Session },
	queries: {
		user: {
			query: CurrentUser,
			args: () => ({}),
			onChange: (result) =>
				SessionMessage.LoadedUser({
					userId: AsyncResult.isSuccess(result) ? result.value : null,
				}),
		},
	},
	restore: false,
}).make({
	init: () => ({ userId: null }),
	update: {
		LoadedUser: (_$, { userId }) => ({ userId }),
	},
});

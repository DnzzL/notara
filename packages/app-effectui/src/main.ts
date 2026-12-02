import { Router } from "@effect/ui";
import { BrowserHost, BrowserRouter } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { AdminApi } from "./AdminApi.ts";
import { App } from "./App.ts";
import { AuthApi } from "./AuthApi.ts";
import { DbApi } from "./DbApi.ts";
import { NotaraApi } from "./NotaraApi.ts";
import { AppRoute } from "./routes.ts";
import { ShareApi } from "./ShareApi.ts";
import { ShellApi } from "./ShellApi.ts";
import { trackFloating } from "./ui/place.ts";

trackFloating();

const Main = BrowserHost.mount(
	App,
	Router.props(AppRoute).pipe(
		Effect.map((props) => ({ ...props, origin: window.location.origin })),
	),
	document.getElementById("root")!,
).pipe(
	Layer.provide([
		BrowserRouter.layer({ routes: AppRoute }),
		NotaraApi.layer,
		AuthApi.layer,
		AdminApi.layer,
		ShellApi.layer,
		ShareApi.layer,
		DbApi.layer,
	]),
);

Layer.launch(Main).pipe(Effect.runFork);

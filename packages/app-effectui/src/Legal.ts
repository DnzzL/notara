import type { View } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";

type H = Html.H<never>;

const LAST_UPDATED = "2026-07-01";
const EMAIL = "legrand.thomas5@hotmail.fr";

/** Back link + article frame shared by the text pages (privacy, terms, agents). */
export const legalPage = <const B extends View.Children<never>>(
	h: H,
	title: string,
	...body: B
) =>
	h.div
		.class("legal-page")
		.children(
			h.nav
				.class("legal-nav")
				.children(
					h.a.attr("href", "/").class("legal-back").children("← Notara"),
				),
			h.article.class("legal-content").children(h.h1.children(title), ...body),
		);

const mail = (h: H) => h.a.attr("href", `mailto:${EMAIL}`).children(EMAIL);

const external = (h: H, href: string, label: string) =>
	h.a
		.attr("href", href)
		.attr("target", "_blank")
		.attr("rel", "noopener noreferrer")
		.children(label);

const legalComponent = <V extends View.Content<never, any>>(
	name: string,
	view: (h: H) => V,
) =>
	Html.component({ name, model: Schema.Null, message: Schema.Never }).make({
		init: () => null,
		update: ($) => $.model,
		view: (h) => view(h),
	});

export const PrivacyPage = legalComponent("PrivacyPage", (h) =>
	legalPage(
		h,
		"Privacy Policy",
		h.p.class("legal-meta").children(`Last updated: ${LAST_UPDATED}`),
		h.p.children(
			"This policy explains what personal data is collected when you visit ",
			h.strong.children("notara.app"),
			", why, on what legal basis, and what rights you have over it. It is written to comply with the EU General Data Protection Regulation (GDPR).",
		),
		h.h2.children("1. Scope of this policy"),
		h.p.children(
			"Notara is a ",
			h.strong.children("self-hosted product"),
			". When you self-host and run Notara on your own machine or server, all data you create inside it stays entirely under your control — we have no access to it and this policy does not apply to it.",
		),
		h.p.children(
			"This policy only covers the ",
			h.strong.children("notara.app marketing website"),
			", operated by Thomas Legrand. We do not currently offer a hosted cloud version of Notara.",
		),
		h.h2.children("2. Who is the data controller?"),
		h.p.children(
			"Thomas Legrand, sole developer of Notara. Contact: ",
			mail(h),
			".",
		),
		h.h2.children("3. What data we collect on notara.app, and why"),
		h.h3.children("3.1 Product analytics (with consent only)"),
		h.ul.children(
			h.li.children(
				h.strong.children("PostHog events"),
				" — page views and clicks. We use this to understand how to improve the landing page.",
			),
		),
		h.p.children(
			h.strong.children("Legal basis:"),
			" consent (Art. 6(1)(a) GDPR). Analytics are ",
			h.em.children("only"),
			" enabled after you accept the cookie banner. You can withdraw consent at any time by clearing the ",
			h.code.children(" notara_consent "),
			" entry in your browser's local storage, or by emailing us.",
		),
		h.p.children(
			"PostHog is hosted in the EU (eu.i.posthog.com). We do not enable session replay. We do not share analytics data with third parties for advertising.",
		),
		h.h3.children("3.2 Contact emails"),
		h.p.children(
			"If you email us directly, we receive your email address and message content solely to respond to your enquiry.",
		),
		h.p.children(
			h.strong.children("Legal basis:"),
			" legitimate interest (Art. 6(1)(f) GDPR).",
		),
		h.h2.children("4. Cookies and similar technologies"),
		h.p.children("We use the following first-party storage on notara.app:"),
		h.ul.children(
			h.li.children(
				h.strong.children("notara_consent"),
				" (local storage) — records your analytics consent choice. Strictly necessary to honour your preference.",
			),
			h.li.children(
				h.strong.children("PostHog analytics cookies and local storage"),
				" — optional, set only after consent.",
			),
		),
		h.p.children(
			"We do not use third-party advertising cookies. We do not use cross-site trackers.",
		),
		h.h2.children("5. Data retention"),
		h.ul.children(
			h.li.children(
				"Analytics events: retained for 12 months in PostHog, then deleted.",
			),
			h.li.children(
				"Contact emails: kept only as long as needed to handle your enquiry.",
			),
		),
		h.h2.children("6. Your rights under GDPR"),
		h.p.children("You have the right to:"),
		h.ul.children(
			h.li.children(
				h.strong.children("Access"),
				" a copy of your personal data (Art. 15).",
			),
			h.li.children(
				h.strong.children("Rectify"),
				" inaccurate data (Art. 16).",
			),
			h.li.children(
				h.strong.children("Erase"),
				' your data — the "right to be forgotten" (Art. 17).',
			),
			h.li.children(
				h.strong.children("Restrict"),
				" processing in certain circumstances (Art. 18).",
			),
			h.li.children(
				h.strong.children("Object"),
				" to processing based on legitimate interest (Art. 21).",
			),
			h.li.children(
				h.strong.children("Withdraw consent"),
				" for analytics at any time, with no effect on processing done before withdrawal.",
			),
			h.li.children(
				h.strong.children("Lodge a complaint"),
				" with your local supervisory authority (in France: ",
				external(h, "https://www.cnil.fr", "CNIL"),
				").",
			),
		),
		h.p.children(
			"To exercise any of these rights, email ",
			mail(h),
			". We will respond within 30 days.",
		),
		h.h2.children("7. Children"),
		h.p.children(
			"Notara is not intended for users under 16. We do not knowingly collect data from children.",
		),
		h.h2.children("8. Changes to this policy"),
		h.p.children(
			"If we materially change this policy we will update the date at the top. The latest version always lives at this URL.",
		),
	),
);

export const TermsPage = legalComponent("TermsPage", (h) =>
	legalPage(
		h,
		"Terms of Service",
		h.p.class("legal-meta").children(`Last updated: ${LAST_UPDATED}`),
		h.p.children(
			'These terms govern your use of the Notara marketing site and any hosted services operated by Thomas Legrand (sole developer, "we"). Your separate license to the Notara software is covered by the ',
			external(
				h,
				"https://github.com/dnzzl/notara/blob/main/LICENSE",
				"LICENSE",
			),
			" file in the source repository, not by this document.",
		),
		h.h2.children("1. The service"),
		h.p.children(
			"Notara is an open-source, self-hostable Notion alternative. It is free software under the GNU Affero General Public License, version 3 or later: the source lives in a public GitHub repository, and you may run, study, modify, and redistribute it — including for commercial use — so long as you pass the same freedoms on, and make your modified source available to anyone you let use it over a network. The full terms are in ",
			h.code.children("LICENSE"),
			" in the source tree.",
		),
		h.h2.children("2. Account creation"),
		h.p.children(
			"You must provide accurate information when creating an account. You are responsible for keeping your password secure and for everything that happens under your account. You must be at least 16 years old.",
		),
		h.h2.children("3. Acceptable use"),
		h.p.children("You agree not to use Notara to:"),
		h.ul.children(
			h.li.children("Violate any law, regulation, or third party's rights."),
			h.li.children("Send spam, malware, or unsolicited communications."),
			h.li.children(
				"Attempt to gain unauthorized access to other accounts or our infrastructure.",
			),
			h.li.children(
				"Reverse-engineer the software except as allowed by the license.",
			),
		),
		h.h2.children("4. Payments"),
		h.p.children(
			"Notara is free to self-host — the marketing site sells nothing and we take no payment for the software. Your rights to the source are granted by the AGPL-3.0-or-later licence, not by a purchase.",
		),
		h.h2.children("5. Updates and changes"),
		h.p.children(
			"We may push updates to the public source repository at any time; they are available to everyone under the licence. We may change the product in ways that require migration; we will document those migrations in the release notes.",
		),
		h.h2.children("6. Service availability"),
		h.p.children(
			'The marketing site and (future) hosted cloud version are provided "as is" without any uptime guarantee. We aim for best-effort availability and will be transparent when things break.',
		),
		h.h2.children("7. Limitation of liability"),
		h.p.children(
			"To the maximum extent permitted by law, our aggregate liability arising from or related to your use of Notara is limited to the amount you paid us in the 12 months before the event giving rise to the claim. We are not liable for indirect, incidental, consequential, or punitive damages.",
		),
		h.h2.children("8. Termination"),
		h.p.children(
			"You may close your account at any time. We may suspend or terminate accounts that breach these terms, after notice where reasonable. License rights to the source code you have already received continue under the terms of the LICENSE file even if your account is closed.",
		),
		h.h2.children("9. Governing law"),
		h.p.children(
			"These terms are governed by the laws of France. Any dispute that cannot be resolved amicably falls under the exclusive jurisdiction of the courts of Paris, France.",
		),
		h.h2.children("10. Contact"),
		h.p.children("Questions? Email ", mail(h), "."),
	),
);

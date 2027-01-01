// The council chip's expansion: its settings as the protocol prompt. Apart from worker.ts so a page test can run it.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { MentionTypeWorker } from "@earendil-works/pi-roam/v1/worker/mentions";
import type { CouncilSubject } from "./contract.ts";
import { type CouncilConfig, councilPrompt } from "./prompt.ts";

type Subject = Static<typeof CouncilSubject>;

export const councilExpander: MentionTypeWorker<Subject> = {
	ids: () => [],
	available: () => ({ kind: "readable" }),
	expand: async (subject) => {
		try {
			return {
				kind: "expanded",
				attributes: [],
				content: [{ type: "text", text: councilPrompt(subject as CouncilConfig) }],
			};
		} catch (error) {
			return { kind: "failed", reason: error instanceof Error ? error.message : String(error) };
		}
	},
};

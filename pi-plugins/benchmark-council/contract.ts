// The council mention: what arming puts in the composer. The chip carries the council's settings; the worker expands
// it into the protocol prompt at send time, so the prompt is never in the text box.
import { arr, num, obj, oneOf, str } from "@earendil-works/pi-roam/v1";
import { THINKING_LEVELS } from "@earendil-works/pi-roam/v1/harness";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { benchmarkCouncilPlugin } from "./plugin.ts";

/** The settings an armed council carries. */
export const CouncilSubject = obj({
	judges: arr(
		obj({
			provider: str(),
			providerName: str(),
			model: str(),
			modelName: str(),
			thinking: oneOf(...THINKING_LEVELS),
			// A catalog id; councilPrompt falls back to the default by index for any other.
			aspect: str(),
		}),
	),
	rounds: num(),
	passScore: num(),
	benchmarkCommand: str(),
});

export const CouncilMention = defineMentionType(benchmarkCouncilPlugin.id("council"), CouncilSubject);

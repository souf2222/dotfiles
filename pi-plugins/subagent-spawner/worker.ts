// The spawn mention on a session's worker: the hidden chip names no thing to read, so it is always readable and
// expands to nothing — the prompt it carries is its label, sent as `@<label>` in the said text.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { mentionExpander } from "@earendil-works/pi-roam/v1/worker/mentions";
import { SpawnMention } from "./contract.ts";

export default defineFacet((_host, self) => {
	mentionExpander(self, SpawnMention, {
		ids: () => [],
		available: () => ({ kind: "readable" }),
		expand: async () => ({ kind: "expanded", attributes: [], content: [] }),
	});
});

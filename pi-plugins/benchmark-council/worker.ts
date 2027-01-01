// The council on the session's worker: the chip in a sent message expands into the protocol prompt.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { mentionExpander } from "@earendil-works/pi-roam/v1/worker/mentions";
import { CouncilMention } from "./contract.ts";
import { councilExpander } from "./expand.ts";

export default defineFacet((_host, self) => {
	mentionExpander(self, CouncilMention, councilExpander);
});

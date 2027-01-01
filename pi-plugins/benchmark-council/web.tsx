// The council on the page: its button in every composer's `controls` slot, its texts, and how its chip shows.
// Arming puts a small council chip in the message; the worker expands it into the protocol at send time.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { GroupIcon } from "@earendil-works/pi-roam/v1/web";
import { mentionType } from "@earendil-works/pi-roam/v1/web/mentions";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { CouncilMention } from "./contract.ts";
import { CouncilButton } from "./council.tsx";
import "./council.css";
import { messages } from "./messages.ts";
import { benchmarkCouncilWeb } from "./web-plugin.ts";

export default defineFacet((_host, self) => {
	// The controls row inside the field, in every composer that takes the controls slot: a session's and a start screen's.
	composerPart(self, { slot: "controls", part: benchmarkCouncilWeb.id("council"), component: CouncilButton });
	mentionType(self, CouncilMention, { title: messages.message("title"), icon: GroupIcon });
	self.contribute(Translations, messages.translations);
});

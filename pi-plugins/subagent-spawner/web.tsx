// The subagent spawner on the page: its button in every composer's `controls` slot (beside Send inside the field),
// its spawn mention (hidden in the text box, drawn as the prompt in the chat), and its texts.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { SmartToyIcon } from "@earendil-works/pi-roam/v1/web";
import { mentionType } from "@earendil-works/pi-roam/v1/web/mentions";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { SpawnMention } from "./contract.ts";
import { messages } from "./messages.ts";
import { SpawnChip, SpawnSubagentButton } from "./spawner.tsx";
import "./spawner.css";
import { subagentSpawnerWeb } from "./web-plugin.ts";

export default defineFacet((_host, self) => {
	// The controls row inside the field, in every composer that takes the controls slot: a session's and a start screen's.
	composerPart(self, { slot: "controls", part: subagentSpawnerWeb.id("spawn"), component: SpawnSubagentButton });
	mentionType(self, SpawnMention, { title: messages.message("trigger"), icon: SmartToyIcon, chip: SpawnChip });
	self.contribute(Translations, messages.translations);
});

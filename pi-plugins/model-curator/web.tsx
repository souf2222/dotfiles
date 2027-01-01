// The model curator on the page: its preference's row in the person's Preferences (under Models), and its two
// replacements of the providers plugin's tokens: `ModelPicker` and `ModelCommands`, curated by the preference.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import { preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { ModelCommands, ModelPicker } from "@earendil-works/pi-roam/v1/web/providers";
import { CuratedModelCommands } from "./curated-commands.tsx";
import { CuratedModelPicker } from "./curated-picker.tsx";
import { CurationControl } from "./curation-control.tsx";
import "./curator.css";
import { messages } from "./messages.ts";
import { CurationPref } from "./preference.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	preferenceView(self, {
		preference: CurationPref,
		title: messages.message("prefTitle"),
		group: messages.message("prefGroup"),
		description: messages.message("prefHint"),
		component: CurationControl,
	});
	self.contribute(Components, [
		componentOf(ModelPicker, CuratedModelPicker, { replaces: true }),
		componentOf(ModelCommands, CuratedModelCommands, { replaces: true }),
	]);
});

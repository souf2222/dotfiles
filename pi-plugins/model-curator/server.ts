// roam-test: keeps no state
// The model curator on the server: declares the person's curation preference, so the preferences plugin knows its key,
// version and schema and accepts writes to it. The declaration lives in preference.ts, shared with the page.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { CurationPref } from "./preference.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [CurationPref]);
});

// The GitHub theme's server facet: declares the preference, so the preferences plugin knows its key, version and
// values and accepts writes to it. The declaration lives in theme.ts, shared with the page.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { GitHubTheme } from "./theme.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [GitHubTheme]);
});

// The person's curation, a preference of the plugin's own: per model provider, the models hidden from the pickers and the
// ones pinned as favorites. Shared by the server facet (which declares it) and the page (which reads and writes it).

import { arr, map, obj, str } from "@earendil-works/pi-roam/v1";
import { modelCuratorPlugin } from "./plugin.ts";

/** What is stored: per provider id, the hidden model ids and the favorite model ids (mutable, as JSON stores them). */
export type CurationValue = { [provider: string]: { hidden: string[]; favorites: string[] } };

/** The person's model curation, for all of their pages. */
export const CurationPref = modelCuratorPlugin.preference<CurationValue>("curation", {
	version: 1,
	schema: map(obj({ hidden: arr(str()), favorites: arr(str()) })),
	default: {},
});

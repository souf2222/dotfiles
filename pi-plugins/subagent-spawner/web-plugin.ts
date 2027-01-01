// The maker of the plugin's names on the page (`/v1/web`'s `plugin`): the composer part's name and the page slot that
// remembers the last model and heartbeat. A module of its own, so every page file declaring a name imports it without
// a cycle.

import { plugin } from "@earendil-works/pi-roam/v1/web";

/** The maker of the plugin's names on the page. */
export const subagentSpawnerWeb = plugin("soufiane.subagent-spawner");

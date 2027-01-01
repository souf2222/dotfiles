// The person's GitHub theme choice: off, or GitHub Light / GitHub Dark. The choice is stored per person, like the
// chrome's theme, but this plugin's own: the chrome's `pi.chrome.theme` only knows system, light and dark, so the
// GitHub look rides alongside it and wins while it is on.

import { oneOf } from "@earendil-works/pi-roam/v1";
import { githubThemePlugin } from "./plugin.ts";

/** The GitHub theme: off (the page's own theme), or GitHub Light or GitHub Dark. */
export type GitHubThemeValue = "off" | "light" | "dark";

/** The person's GitHub theme, for all of their pages. */
export const GitHubTheme = githubThemePlugin.preference<GitHubThemeValue>("theme", {
	version: 1,
	schema: oneOf("off", "light", "dark"),
	default: "off",
});

/** The GitHub theme's choices, in the order they are offered. */
export const GITHUB_THEMES = ["off", "light", "dark"] as const;

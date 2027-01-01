// The GitHub theme on the page: a hold for the page's life that stamps `data-github-theme` on `<html>` (the
// plugin's stylesheet re-points the page's semantic tokens at GitHub's palette while it is set), and the preference's
// row in the person's own settings under Appearance.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	preferenceView,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { useLayoutEffect } from "react";
import { messages } from "./messages.ts";
import "./github-theme.css";
import { GITHUB_THEMES, GitHubTheme, type GitHubThemeValue } from "./theme.ts";

/** The browser's bar colour for a GitHub theme, the theme's canvas. */
const BAR_COLORS = { light: "#ffffff", dark: "#010409" } as const;

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, GitHubThemeHold);
	preferenceView(self, {
		preference: GitHubTheme,
		title: messages.message("githubTheme"),
		group: messages.message("appearance"),
		description: messages.message("githubThemeHint"),
		component: GitHubThemePicker,
	});
});

/**
 * Applies the person's GitHub theme for the page's life: off leaves the page's own theme alone; light or dark stamps
 * the attribute the plugin's stylesheet (`github-theme.css`) keys on, and the browser's bar colour with it. The
 * stylesheet is bundled with the plugin and loaded after the page's token sheet, so its overrides win.
 */
function GitHubThemeHold() {
	const [theme] = usePreference(GitHubTheme);
	useLayoutEffect(() => {
		const root = document.documentElement;
		if (theme === "off") {
			delete root.dataset.githubTheme;
			removeBarColor();
			return;
		}
		root.dataset.githubTheme = theme;
		showBarColor(theme);
		return () => {
			delete root.dataset.githubTheme;
			removeBarColor();
		};
	}, [theme]);
	return null;
}

const BAR_COLOR = "data-github-theme-color";

function showBarColor(theme: Exclude<GitHubThemeValue, "off">): void {
	const chosen = document.head.querySelector<HTMLMetaElement>(`meta[${BAR_COLOR}]`);
	const color = chosen ?? document.createElement("meta");
	color.name = "theme-color";
	color.content = BAR_COLORS[theme];
	if (chosen === null) {
		color.setAttribute(BAR_COLOR, "");
		document.head.prepend(color);
	}
}

function removeBarColor(): void {
	document.head.querySelector(`meta[${BAR_COLOR}]`)?.remove();
}

/** The GitHub theme's control: Off, GitHub Light or GitHub Dark, saved at once, a refusal under it. */
function GitHubThemePicker(named: PreferenceControlProps) {
	const [theme, set] = usePreference(GitHubTheme);
	const { t } = useMessages(messages);
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": GitHubTheme.name }}
			onPick={set}
			options={GITHUB_THEMES.map((value) => ({ value, label: t(value) }))}
			value={theme}
			{...named}
		/>
	);
}

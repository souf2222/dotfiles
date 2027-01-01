// The plugin's texts people read: its preference's title, group, hint and the choices.

import { githubThemePlugin } from "./plugin.ts";

export const messages = githubThemePlugin.messages({
	en: {
		githubTheme: "GitHub theme",
		appearance: "Appearance",
		githubThemeHint: "GitHub's colours and fonts, on top of the page's own theme.",
		off: "Off",
		light: "GitHub Light",
		dark: "GitHub Dark",
	},
	de: {
		githubTheme: "GitHub-Design",
		appearance: "Erscheinungsbild",
		githubThemeHint: "GitHubs Farben und Schriften über dem eigenen Design der Seite.",
		off: "Aus",
		light: "GitHub Hell",
		dark: "GitHub Dunkel",
	},
});

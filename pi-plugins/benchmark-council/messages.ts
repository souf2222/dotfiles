// The plugin's texts people read: its trigger in the composer's controls row and its council panel.

import { ASPECTS, type AspectId } from "./aspects.ts";
import { benchmarkCouncilPlugin } from "./plugin.ts";

/** The thinking levels as people read them (the model's own ids stay in the subject and the prompt). */
const LEVELS: Readonly<Record<string, string>> = {
	off: "Off",
	minimal: "Minimal",
	low: "Low",
	medium: "Medium",
	high: "High",
	xhigh: "Extra high",
	max: "Max",
};

const LEVELS_DE: Readonly<Record<string, string>> = {
	off: "Aus",
	minimal: "Minimal",
	low: "Niedrig",
	medium: "Mittel",
	high: "Hoch",
	xhigh: "Sehr hoch",
	max: "Maximal",
};

/** The aspect ids as people read them, per language (the prompt's own labels stay English). The English map is
 * derived from the catalog in aspects.ts, so a new or renamed aspect reaches the panel without a second edit;
 * only the German map is hand-written, and its `Record<AspectId, string>` type makes a missing or extra key a
 * compile error instead of a silent fallback to the raw id. */
const ASPECT_LABELS: Readonly<Record<AspectId, string>> = Object.fromEntries(
	ASPECTS.map((aspect) => [aspect.id, aspect.label]),
) as Readonly<Record<AspectId, string>>;

const ASPECT_LABELS_DE: Readonly<Record<AspectId, string>> = {
	general: "Allgemein",
	correctness: "Korrektheit",
	security: "Sicherheit",
	a11y: "Barrierefreiheit",
	speed: "Leistung",
	design: "Design",
	ux: "Nutzererfahrung",
	architecture: "Architektur",
	elegance: "Eleganz",
	tests: "Tests",
	docs: "Dokumentation",
};

export const messages = benchmarkCouncilPlugin.messages({
	en: {
		open: "Run a council…",
		trigger: "Council",
		title: "Council",
		changeCouncil: "Change council settings",
		disarmCouncil: "Disarm council",
		chipLabel: (summary: string) => `Council: ${summary} — change settings`,
		judges: "Judges",
		chooseModel: "Choose a model",
		changeModel: (n: number) => `Change model for judge ${n}`,
		search: "Search models",
		searchClear: "Clear search",
		models: "Models",
		favorites: "Favorites",
		loading: "Loading models…",
		noModels: "No models offered here.",
		noneFound: (query: string) => `No models match “${query}”.`,
		thinking: "Thinking",
		level: (level: string) => LEVELS[level] ?? level,
		rounds: "Rounds",
		passScore: "Pass score",
		scoreValue: (value: string) => `${value} / 10`,
		benchmarkCommand: "Benchmark command (optional)",
		benchmarkPlaceholder: "npm run benchmark",
		benchmarkHint:
			"Leave empty to have the worker build a benchmark in Phase 0, or enter an existing command to use its script as-is.",
		benchmarkHintNoMeasured:
			"No measured judge: leave empty unless the repository already has a benchmark; a benchmark is only built when a measured judge exists or a command is given — if a command is given with no measured judge, the numbers appear in the report only and no verdict may use them.",
		aspect: (id: AspectId) => ASPECT_LABELS[id],
		aspectFor: (n: number) => `Aspect for judge ${n}`,
		duplicate: (first: number, second: number) =>
			`Judge ${second} uses the same model as judge ${first}. Pick a different model.`,
		incomplete: "Pick a model for each judge.",
		arm: "Arm council",
		current: "current",
		free: "free",
		favorite: (model: string) => `Star ${model}`,
		unfavorite: (model: string) => `Unstar ${model}`,
		keys: "Esc close",
		// The arrow/Enter keys work only in the nested model list's search (see ModelList), so the hint lives
		// there, not in the panel footer.
		listKeys: "↑↓ move · ⏎ pick · Esc close",
		pickHint: "Arm it and your next message runs the council.",
		armedHint: "Armed — your next message runs it.",
		close: "Close",
		judgeEmptyLabel: (n: number) => `Judge ${n}: Choose a model`,
		judgePickedLabel: (n: number, model: string, aspect: AspectId) =>
			`Judge ${n}: ${model}, ${ASPECT_LABELS[aspect]}, change model`,
	},
	de: {
		open: "Rat starten…",
		trigger: "Rat",
		title: "Rat",
		changeCouncil: "Rat-Einstellungen ändern",
		disarmCouncil: "Rat deaktivieren",
		chipLabel: (summary: string) => `Rat: ${summary} — Einstellungen ändern`,
		judges: "Richter",
		chooseModel: "Modell wählen",
		changeModel: (n: number) => `Modell für Richter ${n} ändern`,
		search: "Modelle suchen",
		searchClear: "Suche leeren",
		models: "Modelle",
		favorites: "Favoriten",
		loading: "Modelle werden geladen…",
		noModels: "Hier werden keine Modelle angeboten.",
		noneFound: (query: string) => `Kein Modell passt zu „${query}“.`,
		thinking: "Denkstufe",
		level: (level: string) => LEVELS_DE[level] ?? level,
		rounds: "Runden",
		passScore: "Bestehensgrenze",
		scoreValue: (value: string) => `${value} / 10`,
		benchmarkCommand: "Benchmark-Befehl (optional)",
		benchmarkPlaceholder: "npm run benchmark",
		benchmarkHint:
			"Leer lassen, damit der Worker in Phase 0 eine Benchmark baut, oder einen bestehenden Befehl eingeben, um dessen Skript unverändert zu nutzen.",
		benchmarkHintNoMeasured:
			"Kein gemessener Richter: leer lassen, außer das Repo hat schon eine Benchmark; eine Benchmark wird nur gebaut, wenn ein gemessener Richter existiert oder ein Befehl angegeben ist — wenn ein Befehl ohne gemessenen Richter angegeben ist, erscheinen die Zahlen nur im Bericht und kein Urteil darf sie verwenden.",
		aspect: (id: AspectId) => ASPECT_LABELS_DE[id],
		aspectFor: (n: number) => `Aspekt für Richter ${n}`,
		duplicate: (first: number, second: number) =>
			`Richter ${second} nutzt dasselbe Modell wie Richter ${first}. Wähle ein anderes Modell.`,
		incomplete: "Wähle für jeden Richter ein Modell.",
		arm: "Rat aktivieren",
		current: "aktuell",
		free: "gratis",
		favorite: (model: string) => `${model} anpinnen`,
		unfavorite: (model: string) => `${model} lösen`,
		keys: "Esc schließen",
		listKeys: "↑↓ bewegen · ⏎ wählen · Esc schließen",
		pickHint: "Aktiviere ihn, und deine nächste Nachricht führt den Rat aus.",
		armedHint: "Aktiviert — deine nächste Nachricht führt ihn aus.",
		close: "Schließen",
		judgeEmptyLabel: (n: number) => `Richter ${n}: Modell wählen`,
		judgePickedLabel: (n: number, model: string, aspect: AspectId) =>
			`Richter ${n}: ${model}, ${ASPECT_LABELS_DE[aspect]}, Modell wechseln`,
	},
});

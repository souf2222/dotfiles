// The model-name, search and thinking helpers the judge picker and the model list share: folding and matching a
// typed query, the dimmed name split for packing suffixes (`splitModelName` feeds the judge row and the model
// list), context-window tags, and the thinking level a model starts at. Headless (no prompt text, no React), so curation.ts and council.tsx import them without pulling
// in the council protocol in prompt.ts. Tested in test/models.test.ts.

import type { ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";

/** Fold text for searching: lowercase, strip accents, and keep only a-z and 0-9. */
function fold(text: string): string {
	return text
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]/g, "");
}

/** Whether every character of word appears in order inside text. */
function isSubsequence(word: string, text: string): boolean {
	let index = 0;
	for (const char of text) {
		if (char === word[index]) index += 1;
		if (index === word.length) return true;
	}
	return index === word.length;
}

/** The dropdown's search: does the model match the typed query? Every word must match its name, its id or its provider's name. */
export function matchesQuery(
	info: { readonly name: string; readonly model: string },
	providerLabel: string,
	query: string,
): boolean {
	const texts = [fold(info.name), fold(info.model), fold(providerLabel)];
	const words = query
		.split(/[\s/]+/)
		.map(fold)
		.filter((word) => word.length > 0);
	return words.every((word) => texts.some((text) => text.includes(word) || isSubsequence(word, text)));
}

/**
 * The tokens at the end of a model's shown name that say how it is packed or served, each with whether it is
 * a parameter-size token (`A3B`, kept in the main name's suffix grouping) or a packing/serving one (`oQ4e`,
 * `MTP`, `Preview`). One table feeds `splitModelName`, so a token cannot be added in one place and missed
 * in another.
 */
const SUFFIX_TOKENS: readonly { readonly pattern: RegExp; readonly keep: boolean }[] = [
	{ pattern: /oQ\d+e(?:-\w+)?/, keep: false },
	{ pattern: /A\d+B/, keep: true },
	{ pattern: /(?:MTP|mtp|Preview|batch|TEE|tee|free)/, keep: false },
	{ pattern: /:\w+/, keep: false },
	{ pattern: /\((?:batch|tee|free)\)/, keep: false },
];

/** A whole-token regex for the suffix tokens, parameter-size ones only when `includeKept`. */
function suffixRegex(includeKept: boolean): RegExp {
	const parts = SUFFIX_TOKENS.filter((token) => includeKept || !token.keep).map((token) => token.pattern.source);
	return new RegExp(`^(?:${parts.join("|")})$`);
}

/** Every suffix token, parameter-size ones included: dimmed after the name in the model list and judge row. */
const SUFFIX_TOKEN = suffixRegex(true);

/**
 * A model's shown name split in two: the name itself, and the packing or serving suffix at its end (oQ4e, A3B, MTP,
 * Preview …), shown dimmed after it — "Qwen4 35B" + "A3B oQ4e MTP". The judge row renders this split (main name,
 * then the suffix dimmed), with the full name in its tooltip and aria-label.
 */
export function splitModelName(name: string): { readonly main: string; readonly suffix: string } {
	const words = name.trim().split(/\s+/);
	let at = words.length;
	while (at > 1 && SUFFIX_TOKEN.test(words[at - 1] ?? "")) at -= 1;
	return { main: words.slice(0, at).join(" "), suffix: words.slice(at).join(" ") };
}

/** A model's context window in short words: "128K", "516K", "1M" (binary units, as context windows are counted). */
export function contextTag(tokens: number): string {
	if (!Number.isFinite(tokens) || tokens <= 0) return "";
	if (tokens >= 1024 * 1024) return `${Math.round(tokens / (1024 * 1024))}M`;
	return `${Math.round(tokens / 1024)}K`;
}

/** The thinking levels a spawn starts at, preferred in this order: medium where the model runs at it, else the first preferred one it runs at. */
const THINKING_PREFERENCE: readonly ThinkingLevel[] = ["medium", "low", "high", "minimal", "xhigh", "max", "off"];

/** The thinking level a judge on a model starts at (see THINKING_PREFERENCE). */
export function defaultThinking(levels: readonly ThinkingLevel[]): ThinkingLevel {
	return THINKING_PREFERENCE.find((level) => levels.includes(level)) ?? levels[0] ?? "off";
}

/**
 * The thinking level a pick runs at on a model: `wanted` where the model runs at it (a level chosen for another
 * model, or remembered before the model changed), else the model's default (`defaultThinking`).
 */
export function offeredThinking(
	levels: readonly ThinkingLevel[],
	wanted: ThinkingLevel | null | undefined,
): ThinkingLevel {
	return wanted !== null && wanted !== undefined && levels.includes(wanted) ? wanted : defaultThinking(levels);
}

// Tests for the pure curation helpers in ../curation.ts.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	type Curation,
	countsOf,
	curateRows,
	EMPTY_CURATION,
	favoriteModels,
	hideModels,
	isFavorite,
	isHidden,
	matchesQuery,
	type ProviderRowLike,
	showModels,
	toggleFavorite,
	toggleHidden,
} from "../curation.ts";

const rows: ProviderRowLike[] = [
	{
		provider: "openai",
		name: "OpenAI",
		providerName: "openai",
		models: [
			{ model: "gpt-5.2", name: "GPT 5.2" },
			{ model: "gpt-5-mini", name: "GPT 5 Mini" },
		],
	},
	{
		provider: "anthropic",
		name: "Anthropic",
		providerName: "anthropic",
		models: [
			{ model: "claude-sonnet-4-6", name: "Claude Sonnet 4.6" },
			{ model: "claude-opus-4-6", name: "Claude Opus 4.6" },
		],
	},
];

it("hide then unhide", () => {
	const hidden = toggleHidden(EMPTY_CURATION, "openai", "gpt-5.2");
	assert.equal(isHidden(hidden, "openai", "gpt-5.2"), true);
	assert.deepEqual(hidden, { openai: { hidden: ["gpt-5.2"], favorites: [] } });
	const shown = toggleHidden(hidden, "openai", "gpt-5.2");
	assert.equal(isHidden(shown, "openai", "gpt-5.2"), false);
	assert.deepEqual(shown, {});
});

it("favorite then unfavorite", () => {
	const favorited = toggleFavorite(EMPTY_CURATION, "anthropic", "claude-sonnet-4-6");
	assert.equal(isFavorite(favorited, "anthropic", "claude-sonnet-4-6"), true);
	assert.deepEqual(favorited, { anthropic: { hidden: [], favorites: ["claude-sonnet-4-6"] } });
	const unfavorited = toggleFavorite(favorited, "anthropic", "claude-sonnet-4-6");
	assert.equal(isFavorite(unfavorited, "anthropic", "claude-sonnet-4-6"), false);
	assert.deepEqual(unfavorited, {});
});

it("hiding a favorite removes it from favorites", () => {
	const favorited = toggleFavorite(EMPTY_CURATION, "openai", "gpt-5.2");
	const hidden = toggleHidden(favorited, "openai", "gpt-5.2");
	assert.equal(isHidden(hidden, "openai", "gpt-5.2"), true);
	assert.equal(isFavorite(hidden, "openai", "gpt-5.2"), false);
	assert.deepEqual(hidden, { openai: { hidden: ["gpt-5.2"], favorites: [] } });
});

it("favoriting a hidden model unhides it", () => {
	const hidden = toggleHidden(EMPTY_CURATION, "openai", "gpt-5.2");
	const favorited = toggleFavorite(hidden, "openai", "gpt-5.2");
	assert.equal(isFavorite(favorited, "openai", "gpt-5.2"), true);
	assert.equal(isHidden(favorited, "openai", "gpt-5.2"), false);
	assert.deepEqual(favorited, { openai: { hidden: [], favorites: ["gpt-5.2"] } });
});

it("an empty provider entry is removed, other providers are kept", () => {
	const curation: Curation = {
		openai: { hidden: ["gpt-5.2"], favorites: [] },
		anthropic: { hidden: [], favorites: ["claude-sonnet-4-6"] },
	};
	const next = toggleHidden(curation, "openai", "gpt-5.2");
	assert.deepEqual(next, { anthropic: { hidden: [], favorites: ["claude-sonnet-4-6"] } });
});

it("toggles do not mutate their input", () => {
	const curation: Curation = { openai: { hidden: ["gpt-5.2"], favorites: ["gpt-5-mini"] } };
	const snapshot: Curation = { openai: { hidden: ["gpt-5.2"], favorites: ["gpt-5-mini"] } };
	const nextHidden = toggleHidden(curation, "openai", "gpt-5-mini");
	const nextFavorite = toggleFavorite(curation, "openai", "gpt-5.2");
	assert.deepEqual(curation, snapshot);
	assert.notEqual(nextHidden, curation);
	assert.notEqual(nextFavorite, curation);
});

it("countsOf counts hidden and favorites, and is 0/0 for a missing provider", () => {
	const curation: Curation = {
		openai: { hidden: ["gpt-5.2", "gpt-5-mini"], favorites: ["gpt-5-nano"] },
	};
	assert.deepEqual(countsOf(curation, "openai"), { hidden: 2, favorites: 1 });
	assert.deepEqual(countsOf(curation, "anthropic"), { hidden: 0, favorites: 0 });
	assert.deepEqual(countsOf(EMPTY_CURATION, "openai"), { hidden: 0, favorites: 0 });
});

it("curateRows drops hidden and favorite models, drops empty rows, keeps order, reuses unchanged rows", () => {
	const curation: Curation = {
		openai: { hidden: ["gpt-5.2"], favorites: [] },
		anthropic: { hidden: [], favorites: ["claude-sonnet-4-6", "claude-opus-4-6"] },
	};
	const curated = curateRows(rows, curation);
	assert.deepEqual(curated, [
		{
			provider: "openai",
			name: "OpenAI",
			providerName: "openai",
			models: [{ model: "gpt-5-mini", name: "GPT 5 Mini" }],
		},
	]);
	assert.notEqual(curated[0], rows[0]);

	const untouched = curateRows(rows, EMPTY_CURATION);
	assert.equal(untouched.length, 2);
	assert.equal(untouched[0], rows[0]);
	assert.equal(untouched[1], rows[1]);

	const favoriteOnly = curateRows(rows, {
		anthropic: { hidden: [], favorites: ["claude-sonnet-4-6"] },
	});
	assert.equal(favoriteOnly[0], rows[0]);
	assert.deepEqual(
		favoriteOnly[1].models.map((m) => m.model),
		["claude-opus-4-6"],
	);
});

it("favoriteModels lists favorites in rows order with provider labels", () => {
	const curation: Curation = {
		anthropic: { hidden: [], favorites: ["claude-opus-4-6", "claude-sonnet-4-6"] },
		openai: { hidden: [], favorites: ["gpt-5.2"] },
	};
	assert.deepEqual(favoriteModels(rows, curation), [
		{
			provider: "openai",
			providerLabel: "OpenAI",
			providerName: "openai",
			model: { model: "gpt-5.2", name: "GPT 5.2" },
		},
		{
			provider: "anthropic",
			providerLabel: "Anthropic",
			providerName: "anthropic",
			model: { model: "claude-sonnet-4-6", name: "Claude Sonnet 4.6" },
		},
		{
			provider: "anthropic",
			providerLabel: "Anthropic",
			providerName: "anthropic",
			model: { model: "claude-opus-4-6", name: "Claude Opus 4.6" },
		},
	]);
	// A hidden favorite is not listed.
	const hiddenFavorite = favoriteModels(rows, {
		openai: { hidden: ["gpt-5.2"], favorites: ["gpt-5.2"] },
	});
	assert.deepEqual(hiddenFavorite, []);
});

it("matchesQuery matches folded, subsequence, and slash-separated queries", () => {
	assert.equal(matchesQuery({ model: "gpt-5.2", name: "GPT 5.2" }, "OpenAI", "gpt52"), true);
	assert.equal(
		matchesQuery({ model: "claude-sonnet-4-6", name: "Claude Sonnet 4.6" }, "Anthropic", "anthropic/snnt"),
		true,
	);
	assert.equal(matchesQuery({ model: "claude-opus-4-6", name: "Claude Opus 4.6" }, "Anthropic", "op us46"), true);
	assert.equal(matchesQuery({ model: "gpt-5.2", name: "GPT 5.2" }, "OpenAI", "claude"), false);
	assert.equal(matchesQuery({ model: "gpt-5.2", name: "GPT 5.2" }, "OpenAI", ""), true);
	assert.equal(matchesQuery({ model: "gpt-5.2", name: "GPT 5.2" }, "OpenAI", "  /  "), true);
});

it("matchesQuery folds accents", () => {
	assert.equal(matchesQuery({ model: "claude-glimmer-1-5", name: "Muse Glimmer 1.5" }, "Anthropic", "glimmer"), true);
	assert.equal(matchesQuery({ model: "gpt-5.2", name: "GPT 5.2" }, "OpenAI", "gpt-5.2"), true);
});

it("hideModels hides every model given, drops them from favorites, and keeps the rest", () => {
	const before: Curation = {
		openai: { hidden: ["gpt-5.2"], favorites: ["gpt-5.2"] },
		anthropic: { hidden: [], favorites: ["claude-opus-4-6"] },
	};
	const after = hideModels(before, "anthropic", ["claude-sonnet-4-6", "claude-opus-4-6"]);
	assert.deepEqual(after, {
		openai: { hidden: ["gpt-5.2"], favorites: ["gpt-5.2"] },
		anthropic: { hidden: ["claude-sonnet-4-6", "claude-opus-4-6"], favorites: [] },
	});
	// Nothing given: the curation itself, untouched.
	assert.equal(hideModels(before, "anthropic", []), before);
	// Already hidden: no duplicate.
	assert.deepEqual(hideModels(before, "openai", ["gpt-5.2"]), {
		openai: { hidden: ["gpt-5.2"], favorites: [] },
		anthropic: { hidden: [], favorites: ["claude-opus-4-6"] },
	});
	assert.equal(isHidden(after, "anthropic", "claude-opus-4-6"), true);
	assert.equal(isFavorite(after, "anthropic", "claude-opus-4-6"), false);
	// The input is not mutated.
	assert.deepEqual(before.anthropic, { hidden: [], favorites: ["claude-opus-4-6"] });
});

it("showModels unhides every model given, keeps favorites, and removes an entry left empty", () => {
	const before: Curation = {
		anthropic: { hidden: ["claude-sonnet-4-6", "claude-opus-4-6"], favorites: [] },
		openai: { hidden: ["gpt-5.2"], favorites: [] },
	};
	assert.deepEqual(showModels(before, "anthropic", ["claude-sonnet-4-6", "claude-opus-4-6"]), {
		openai: { hidden: ["gpt-5.2"], favorites: [] },
	});
	assert.deepEqual(showModels(before, "openai", ["gpt-5.2", "not-hidden"]), { anthropic: before.anthropic });
	// A provider with no entry, or no models given: the curation itself.
	assert.equal(showModels(before, "missing", ["x"]), before);
	assert.equal(showModels(before, "openai", []), before);
	// A favorite of a shown model stays a favorite.
	const both = showModels({ anthropic: { hidden: ["a"], favorites: ["b"] } }, "anthropic", ["a"]);
	assert.deepEqual(both, { anthropic: { hidden: [], favorites: ["b"] } });
});

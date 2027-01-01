// Tests for the model curation in ../curation.ts: the model curator's preference filters the list as its picker does.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { ModelId, ModelInfo, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { type CurationValue, isFavorite, isHidden, listed, ModelCuration, toggleFavorite } from "../curation.ts";

/** A model as the list gives it: only the fields this plugin reads. */
function info(model: string, name: string): ModelInfo {
	return {
		model: model as ModelId,
		name,
		reasoning: true,
		thinkingLevels: ["off", "low", "medium", "high"],
		contextWindow: 100_000,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

const rows: ProviderRows[] = [
	{
		provider: "openrouter" as ProviderId,
		name: "OpenRouter",
		providerName: "OpenRouter",
		models: [info("meta/muse-ember", "Meta: Muse Ember"), info("anthropic/claude-sonnet-5", "Claude Sonnet 5")],
	},
	{
		provider: "omlx" as ProviderId,
		name: "omlx",
		providerName: "Compatible endpoint",
		models: [
			info("Muse-Glimmer-1.5-30B-oQ4e", "Muse Glimmer 1.5 30B oQ4e"),
			info("Qwen4-35B-A3B-oQ4e-mtp", "Qwen4 35B A3B oQ4e MTP"),
		],
	},
];

const EMPTY: CurationValue = {};

it("reads the model curator's preference as it declares it", () => {
	assert.equal(ModelCuration.name, "soufiane.model-curator.curation");
	assert.equal(ModelCuration.version, 1);
	assert.deepEqual(ModelCuration.default, {});
});

it("lists every offered model grouped by provider when nothing is curated", () => {
	const { favorites, groups } = listed(rows, EMPTY, "");
	assert.deepEqual(favorites, []);
	assert.deepEqual(
		groups.map((row) => [row.name, row.models.map((each) => each.model)]),
		[
			["OpenRouter", ["meta/muse-ember", "anthropic/claude-sonnet-5"]],
			["omlx", ["Muse-Glimmer-1.5-30B-oQ4e", "Qwen4-35B-A3B-oQ4e-mtp"]],
		],
	);
});

it("leaves hidden models out, and a provider left with none", () => {
	const curation: CurationValue = {
		openrouter: { hidden: ["meta/muse-ember", "anthropic/claude-sonnet-5"], favorites: [] },
	};
	const { groups } = listed(rows, curation, "");
	assert.equal(isHidden(curation, "openrouter", "meta/muse-ember"), true);
	assert.deepEqual(
		groups.map((row) => row.provider),
		["omlx"],
	);
});

it("lifts favorites into their own group, with their provider's name, out of the provider's group", () => {
	const curation: CurationValue = { omlx: { hidden: [], favorites: ["Muse-Glimmer-1.5-30B-oQ4e"] } };
	const { favorites, groups } = listed(rows, curation, "");
	assert.equal(isFavorite(curation, "omlx", "Muse-Glimmer-1.5-30B-oQ4e"), true);
	assert.deepEqual(
		favorites.map((each) => [each.providerLabel, each.info.name]),
		[["omlx", "Muse Glimmer 1.5 30B oQ4e"]],
	);
	assert.deepEqual(
		groups.find((row) => row.provider === "omlx")?.models.map((each) => each.model),
		["Qwen4-35B-A3B-oQ4e-mtp"],
	);
});

it("hides a favorite that is hidden too", () => {
	const curation: CurationValue = {
		omlx: { hidden: ["Muse-Glimmer-1.5-30B-oQ4e"], favorites: ["Muse-Glimmer-1.5-30B-oQ4e"] },
	};
	const { favorites, groups } = listed(rows, curation, "");
	assert.deepEqual(favorites, []);
	assert.deepEqual(
		groups.find((row) => row.provider === "omlx")?.models.map((each) => each.model),
		["Qwen4-35B-A3B-oQ4e-mtp"],
	);
});

it("searches favorites and groups alike, dropping providers left with no match", () => {
	const curation: CurationValue = { omlx: { hidden: [], favorites: ["Qwen4-35B-A3B-oQ4e-mtp"] } };
	const found = listed(rows, curation, "qwen4");
	assert.deepEqual(
		found.favorites.map((each) => each.info.name),
		["Qwen4 35B A3B oQ4e MTP"],
	);
	assert.deepEqual(found.groups, []);
	const glimmer = listed(rows, curation, "glimmer");
	assert.deepEqual(glimmer.favorites, []);
	assert.deepEqual(
		glimmer.groups.map((row) => [row.name, row.models.map((each) => each.model)]),
		[["omlx", ["Muse-Glimmer-1.5-30B-oQ4e"]]],
	);
	assert.deepEqual(listed(rows, curation, "nothing-matches").groups, []);
});

it("stars and unstars a model, favoriting unhiding it, and drops an empty entry", () => {
	const starred = toggleFavorite({}, "omlx", "Muse-Glimmer-1.5-30B-oQ4e");
	assert.equal(isFavorite(starred, "omlx", "Muse-Glimmer-1.5-30B-oQ4e"), true);
	const hiddenStarred = toggleFavorite(
		{ omlx: { hidden: ["Muse-Glimmer-1.5-30B-oQ4e"], favorites: [] } },
		"omlx",
		"Muse-Glimmer-1.5-30B-oQ4e",
	);
	assert.equal(isHidden(hiddenStarred, "omlx", "Muse-Glimmer-1.5-30B-oQ4e"), false);
	assert.equal(isFavorite(hiddenStarred, "omlx", "Muse-Glimmer-1.5-30B-oQ4e"), true);
	assert.deepEqual(toggleFavorite(starred, "omlx", "Muse-Glimmer-1.5-30B-oQ4e"), {});
});

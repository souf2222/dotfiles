// Tests for the model-name, search and thinking helpers in ../models.ts.
import assert from "node:assert/strict";
import { it } from "node:test";
import { contextTag, defaultThinking, matchesQuery, offeredThinking, splitModelName } from "../models.ts";

it("picks a thinking level a model runs at, medium first, and keeps one already picked", () => {
	assert.equal(defaultThinking(["off", "low", "medium", "high"]), "medium");
	assert.equal(defaultThinking(["off", "low"]), "low");
	assert.equal(defaultThinking(["high", "xhigh"]), "high");
	assert.equal(defaultThinking([]), "off");
	const levels = ["off", "low", "medium", "high", "xhigh"] as const;
	assert.equal(offeredThinking(levels, "xhigh"), "xhigh");
	assert.equal(offeredThinking(levels, "off"), "off");
	assert.equal(offeredThinking(levels, "max"), "medium");
	assert.equal(offeredThinking(levels, null), "medium");
});

it("finds models by name, id or provider, every word", () => {
	const info = { name: "Muse Glimmer 1.5 30B oQ4e", model: "Muse-Glimmer-1.5-30B-oQ4e" };
	assert.equal(matchesQuery(info, "omlx", "glimmer"), true);
	assert.equal(matchesQuery(info, "omlx", "omlx 30b"), true);
	assert.equal(matchesQuery(info, "omlx", "gl15"), true);
	assert.equal(matchesQuery(info, "omlx", "claude"), false);
});

it("dims the packing suffix of a model's name and says a context window shortly", () => {
	assert.deepEqual(splitModelName("Muse Glimmer 1.5 30B oQ4e"), { main: "Muse Glimmer 1.5 30B", suffix: "oQ4e" });
	assert.deepEqual(splitModelName("Qwen4 35B A3B oQ4e MTP"), { main: "Qwen4 35B", suffix: "A3B oQ4e MTP" });
	assert.deepEqual(splitModelName("GLM 5.4"), { main: "GLM 5.4", suffix: "" });
	assert.equal(contextTag(131_072), "128K");
	assert.equal(contextTag(1_048_576), "1M");
	assert.equal(contextTag(0), "");
});

it("dims every suffix token in the split, parameter-size ones included, from one token table", () => {
	// A3B-style tokens dim in the split like every other suffix token — all come from the one SUFFIX_TOKENS table.
	assert.deepEqual(splitModelName("GLM 5.3 A2B"), { main: "GLM 5.3", suffix: "A2B" });
	assert.deepEqual(splitModelName("Model 7B free"), { main: "Model 7B", suffix: "free" });
	assert.deepEqual(splitModelName("Model 7B :free"), { main: "Model 7B", suffix: ":free" });
	assert.deepEqual(splitModelName("Model 7B (batch)"), { main: "Model 7B", suffix: "(batch)" });
	assert.deepEqual(splitModelName("Model 7B A2B Preview"), { main: "Model 7B", suffix: "A2B Preview" });
});

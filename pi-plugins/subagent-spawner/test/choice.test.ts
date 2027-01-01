// Tests for the remembered choice in ../choice.ts: the switch's transitions and the model in play.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { ModelInfo, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import {
	disableChoice,
	enableChoice,
	heartbeatChoice,
	INITIAL_CHOICE,
	isEnabled,
	pickChoice,
	type RememberedChoice,
	resolvePicked,
	roundsChoice,
	roundsOf,
	spawnModelOf,
	thinkingChoice,
} from "../choice.ts";
import { DEFAULT_ROUNDS } from "../prompt.ts";

/** A model as the list gives it: only the fields the choice reads. */
function info(model: string, name: string, levels: readonly string[] = ["off", "low", "medium", "high"]): ModelInfo {
	return {
		model: model as ModelInfo["model"],
		name,
		reasoning: true,
		thinkingLevels: levels as ModelInfo["thinkingLevels"],
		contextWindow: 100_000,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

const rows: ProviderRows[] = [
	{
		provider: "openrouter",
		name: "OpenRouter",
		providerName: "OpenRouter",
		models: [info("anthropic/claude-sonnet-5", "Claude Sonnet 5")],
	},
	{
		provider: "omlx",
		name: "omlx",
		providerName: "Compatible endpoint",
		models: [
			info("Muse-Glimmer-1.5-30B-oQ4e", "Muse Glimmer 1.5 30B oQ4e"),
			info("Qwen4-35B-A3B-oQ4e-mtp", "Qwen4 35B A3B oQ4e MTP", ["off", "minimal"]),
		],
	},
] as ProviderRows[];

const chat: ModelChoice = {
	provider: "omlx" as ModelChoice["provider"],
	model: "Qwen4-35B-A3B-oQ4e-mtp" as ModelChoice["model"],
	thinking: "off",
};

it("starts off, and a record written before the switch reads as off", () => {
	assert.equal(isEnabled(INITIAL_CHOICE), false);
	assert.equal(isEnabled({ provider: null, model: null, heartbeat: 300 }), false);
	assert.equal(isEnabled({ provider: null, model: null, heartbeat: 300, enabled: true }), true);
});

it("defaults to the last used model, else the chat's current model, else the first offered", () => {
	assert.equal(
		resolvePicked(rows, { provider: "omlx", model: "Muse-Glimmer-1.5-30B-oQ4e", heartbeat: 300 }, chat)?.info.name,
		"Muse Glimmer 1.5 30B oQ4e",
	);
	assert.equal(resolvePicked(rows, INITIAL_CHOICE, chat)?.info.name, "Qwen4 35B A3B oQ4e MTP");
	assert.equal(resolvePicked(rows, INITIAL_CHOICE, null)?.info.name, "Claude Sonnet 5");
	assert.equal(resolvePicked([], INITIAL_CHOICE, null), undefined);
});

it("keeps the remembered thinking where the model runs at it, else the model's default", () => {
	const remembered: RememberedChoice = {
		provider: "omlx",
		model: "Muse-Glimmer-1.5-30B-oQ4e",
		thinking: "high",
		heartbeat: 300,
	};
	assert.equal(resolvePicked(rows, remembered, null)?.thinking, "high");
	assert.equal(resolvePicked(rows, { ...remembered, thinking: "max" }, null)?.thinking, "medium");
	assert.equal(
		resolvePicked(rows, { ...remembered, model: "Qwen4-35B-A3B-oQ4e-mtp", thinking: "high" }, null)?.thinking,
		"minimal",
	);
});

it("picking turns the switch on and remembers the pick", () => {
	const next = pickChoice(INITIAL_CHOICE, "omlx", "Muse-Glimmer-1.5-30B-oQ4e", "medium");
	assert.equal(isEnabled(next), true);
	assert.equal(next.provider, "omlx");
	assert.equal(next.model, "Muse-Glimmer-1.5-30B-oQ4e");
	assert.equal(next.thinking, "medium");
	assert.equal(next.heartbeat, INITIAL_CHOICE.heartbeat);
});

it("turning the switch off keeps the model, thinking and heartbeat", () => {
	const picked = pickChoice(INITIAL_CHOICE, "omlx", "Muse-Glimmer-1.5-30B-oQ4e", "medium");
	const off = disableChoice(picked);
	assert.equal(isEnabled(off), false);
	assert.deepEqual(
		{ provider: off.provider, model: off.model, thinking: off.thinking, heartbeat: off.heartbeat },
		{ provider: "omlx", model: "Muse-Glimmer-1.5-30B-oQ4e", thinking: "medium", heartbeat: 300 },
	);
});

it("turning the switch on remembers the model in play, or only flips the switch with none", () => {
	const on = enableChoice(INITIAL_CHOICE, resolvePicked(rows, INITIAL_CHOICE, chat));
	assert.equal(isEnabled(on), true);
	assert.equal(on.model, "Qwen4-35B-A3B-oQ4e-mtp");
	assert.equal(on.thinking, "off");
	assert.equal(on.heartbeat, 300);
	assert.deepEqual(enableChoice(INITIAL_CHOICE, undefined), { ...INITIAL_CHOICE, enabled: true });
});

it("defaults to 2 revision rounds, and a record without rounds reads as 2", () => {
	assert.equal(DEFAULT_ROUNDS, 2);
	assert.equal(INITIAL_CHOICE.rounds, 2);
	assert.equal(roundsOf(INITIAL_CHOICE), 2);
	assert.equal(roundsOf({ provider: null, model: null, heartbeat: 300 }), 2);
	assert.equal(roundsOf({ provider: null, model: null, heartbeat: 300, rounds: 4 }), 4);
	assert.equal(roundsOf({ provider: null, model: null, heartbeat: 300, rounds: 1 }), 1);
	assert.equal(roundsOf({ provider: null, model: null, heartbeat: 300, rounds: 99 }), 2);
	assert.equal(roundsOf({ provider: null, model: null, heartbeat: 300, rounds: 0 }), 2);
	assert.equal(roundsOf({ provider: null, model: null, heartbeat: 300, rounds: 2.5 }), 2);
});

it("rounds picks change only their own field and survive other picks", () => {
	const picked = pickChoice(INITIAL_CHOICE, "omlx", "Muse-Glimmer-1.5-30B-oQ4e", "medium");
	assert.equal(picked.rounds, 2);
	const three = roundsChoice(picked, 3);
	assert.equal(three.rounds, 3);
	assert.equal(three.model, picked.model);
	assert.equal(three.thinking, picked.thinking);
	assert.equal(three.heartbeat, picked.heartbeat);
	assert.equal(three.enabled, picked.enabled);
	assert.equal(roundsOf(three), 3);
	assert.equal(thinkingChoice(three, "high").rounds, 3);
	assert.equal(heartbeatChoice(three, 60).rounds, 3);
	assert.equal(pickChoice(three, "omlx", "Qwen4-35B-A3B-oQ4e-mtp", "off").rounds, 3);
});

it("thinking and heartbeat picks change only their own field", () => {
	const picked = pickChoice(INITIAL_CHOICE, "omlx", "Muse-Glimmer-1.5-30B-oQ4e", "medium");
	assert.equal(thinkingChoice(picked, "high").thinking, "high");
	assert.equal(thinkingChoice(picked, "high").enabled, true);
	assert.equal(heartbeatChoice(picked, 60).heartbeat, 60);
	assert.equal(heartbeatChoice(picked, 60).model, picked.model);
});

it("names the spawn model from the model in play", () => {
	const picked = resolvePicked(rows, INITIAL_CHOICE, chat);
	assert.ok(picked !== undefined);
	assert.deepEqual(spawnModelOf(picked), {
		provider: "omlx",
		providerName: "omlx",
		model: "Qwen4-35B-A3B-oQ4e-mtp",
		modelName: "Qwen4 35B A3B oQ4e MTP",
		thinking: "off",
	});
});

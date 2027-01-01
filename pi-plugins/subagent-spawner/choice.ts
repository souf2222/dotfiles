// The remembered subagent choice and its transitions: the model last picked, its thinking level, the heartbeat,
// and whether subagents are enabled (each message starts one). Pure, tested in test/choice.test.ts.

import type { ModelChoice, ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import type { ModelInfo, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import {
	DEFAULT_HEARTBEAT,
	DEFAULT_ROUNDS,
	offeredThinking,
	ROUND_CHOICES,
	type Rounds,
	type SpawnModel,
} from "./prompt.ts";

/** The choice the picker remembers per person and device: the model last picked, its thinking level, the heartbeat, and whether subagents are on. */
export type RememberedChoice = {
	readonly provider: string | null;
	readonly model: string | null;
	/** Left out by records written before the thinking row existed: the model's default then. */
	readonly thinking?: ThinkingLevel | null;
	readonly heartbeat: number;
	/** Left out by records written before the corrections row existed: the default then. */
	readonly rounds?: number;
	/** Left out by records written before the switch existed: off then. */
	readonly enabled?: boolean;
};

/** The choice as first written: nothing picked, the heartbeat at its default, subagents off. */
export const INITIAL_CHOICE: RememberedChoice = {
	provider: null,
	model: null,
	thinking: null,
	heartbeat: DEFAULT_HEARTBEAT,
	rounds: DEFAULT_ROUNDS,
	enabled: false,
};

/** Whether subagents are on in `remembered` (records written before the switch have no `enabled`: off). */
export function isEnabled(remembered: RememberedChoice): boolean {
	return remembered.enabled === true;
}

/** One model in play: its provider's id and name as people know it there, the model itself, and the thinking level it runs at. */
export type PickedModel = {
	readonly provider: string;
	readonly providerLabel: string;
	readonly info: ModelInfo;
	readonly thinking: ThinkingLevel;
};

/** Finds `provider`'s `model` in `rows`, as a `PickedModel` at the thinking level `wanted` where it runs at it. */
function found(
	rows: readonly ProviderRows[],
	provider: string,
	model: string,
	wanted: ThinkingLevel | null | undefined,
): PickedModel | undefined {
	for (const row of rows) {
		if (row.provider !== provider) continue;
		const info = row.models.find((each) => each.model === model);
		if (info === undefined) continue;
		return { provider, providerLabel: row.name, info, thinking: offeredThinking(info.thinkingLevels, wanted) };
	}
	return undefined;
}

/**
 * The model in play: the remembered one where `rows` still offer it, else the chat's current model where offered,
 * else the first offered model — so the picked model is never empty. `undefined`: no rows, or none with a model.
 */
export function resolvePicked(
	rows: readonly ProviderRows[],
	remembered: RememberedChoice,
	chatModel: ModelChoice | null,
): PickedModel | undefined {
	const wanted = remembered.thinking ?? chatModel?.thinking ?? null;
	if (remembered.provider !== null && remembered.model !== null) {
		const rememberedModel = found(rows, remembered.provider, remembered.model, wanted);
		if (rememberedModel !== undefined) return rememberedModel;
	}
	if (chatModel !== null) {
		const chat = found(rows, chatModel.provider, chatModel.model, wanted);
		if (chat !== undefined) return chat;
	}
	for (const row of rows) {
		const first = row.models[0];
		if (first !== undefined) {
			return {
				provider: row.provider,
				providerLabel: row.name,
				info: first,
				thinking: offeredThinking(first.thinkingLevels, wanted),
			};
		}
	}
	return undefined;
}

/** The model as the prompt names it, from the model in play. */
export function spawnModelOf(picked: PickedModel): SpawnModel {
	return {
		provider: picked.provider,
		providerName: picked.providerLabel,
		model: picked.info.model,
		modelName: picked.info.name,
		thinking: picked.thinking,
	};
}

/** Turns subagents on: `picked` (when known) becomes the remembered model and thinking; the heartbeat stands. */
export function enableChoice(before: RememberedChoice, picked: PickedModel | undefined): RememberedChoice {
	return picked === undefined
		? { ...before, enabled: true }
		: { ...before, provider: picked.provider, model: picked.info.model, thinking: picked.thinking, enabled: true };
}

/** Turns subagents off: the picked model, thinking and heartbeat are kept, only the switch goes. */
export function disableChoice(before: RememberedChoice): RememberedChoice {
	return { ...before, enabled: false };
}

/** A model picked in the list: it becomes the remembered model and thinking, and picking turns the switch on. */
export function pickChoice(
	before: RememberedChoice,
	provider: string,
	model: string,
	thinking: ThinkingLevel,
): RememberedChoice {
	return { ...before, provider, model, thinking, enabled: true };
}

/** A thinking level picked while on: remembered for next time. */
export function thinkingChoice(before: RememberedChoice, thinking: ThinkingLevel): RememberedChoice {
	return { ...before, thinking };
}

/** A heartbeat picked while on: remembered for next time. */
export function heartbeatChoice(before: RememberedChoice, heartbeat: number): RememberedChoice {
	return { ...before, heartbeat };
}

/** A correction-round count picked while on: remembered for next time. */
export function roundsChoice(before: RememberedChoice, rounds: number): RememberedChoice {
	return { ...before, rounds };
}

/** The correction rounds in play: the remembered value where it is one of the offered choices, else the default. */
export function roundsOf(remembered: RememberedChoice): Rounds {
	const { rounds } = remembered;
	return rounds !== undefined && (ROUND_CHOICES as readonly number[]).includes(rounds)
		? (rounds as Rounds)
		: DEFAULT_ROUNDS;
}

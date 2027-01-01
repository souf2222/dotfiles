// The spawn mention's contract: what a hidden chip in the composer names — the model a subagent should run on and
// the heartbeat to check on it at. Data only, shared by the page side and the worker side. The chip's label carries
// the wrapped prompt, so the text box never shows it.

import { lit, num, obj, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { subagentSpawnerPlugin } from "./plugin.ts";

/** What a spawn mention names: the model to spawn the subagent on, and the heartbeat interval in seconds (0: none). */
export const SpawnSubject = obj({
	provider: str(),
	providerName: str(),
	model: str(),
	modelName: str(),
	thinking: union([lit("off"), lit("minimal"), lit("low"), lit("medium"), lit("high"), lit("xhigh"), lit("max")]),
	heartbeat: num(),
});

/** What a spawn mention names (see `SpawnSubject`). */
export type SpawnSubject = Static<typeof SpawnSubject>;

/** A subagent spawn: the hidden chip the dropdown puts at the start of the composer's message. */
export const SpawnMention = defineMentionType(subagentSpawnerPlugin.id("spawn"), SpawnSubject);

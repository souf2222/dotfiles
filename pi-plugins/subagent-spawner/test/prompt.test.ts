// Tests for the prompt builder in ../prompt.ts.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	contextTag,
	DEFAULT_ROUNDS,
	defaultThinking,
	HEARTBEAT_CHOICES,
	heartbeatWords,
	matchesQuery,
	offeredThinking,
	PROMPT_START,
	promptPrefixOf,
	ROUND_CHOICES,
	type SpawnModel,
	shortModelName,
	spawnPrompt,
	splitModelName,
	splitPrompt,
	TASK_MARK,
} from "../prompt.ts";

const model: SpawnModel = {
	provider: "87432fca-d57f-578d-9e5d-6ee81bde7de1",
	providerName: "omlx",
	model: "Muse-Glimmer-1.5-30B-oQ4e",
	modelName: "Muse Glimmer 1.5 30B oQ4e",
	thinking: "medium",
};

it("gives the coordinator a two-layer brief naming the model choice the spawn tool takes", () => {
	const prompt = spawnPrompt(model, 300);
	assert.ok(prompt.startsWith("Use your team for the task below on Muse Glimmer 1.5 30B oQ4e (omlx)."));
	assert.ok(
		prompt.includes(
			'pi__subagents__tools__spawn with name "<short name>", model: {"provider":"87432fca-d57f-578d-9e5d-6ee81bde7de1","model":"Muse-Glimmer-1.5-30B-oQ4e","thinking":"medium"}, task: <the brief>, context: "fresh"',
		),
	);
	assert.ok(prompt.includes("wait: true"));
	assert.ok(prompt.includes("ACCEPTANCE CRITERIA"));
	assert.ok(prompt.includes("VERIFY"));
	assert.ok(prompt.includes("max 2 revision rounds"));
	assert.ok(prompt.includes("untrusted"));
	assert.ok(prompt.includes("pi__subagents__tools__answer({ name })"));
	assert.ok(prompt.includes("pi__subagents__tools__send({ to: name, message })"));
	assert.ok(prompt.includes("pi__subagents__tools__stop({ name, archive: true })"));
	assert.ok(prompt.includes("HEARTBEAT"));
	assert.ok(prompt.includes("Every 5 minutes"));
	const words = prompt.split(/\s+/).filter((word) => word.length > 0).length;
	assert.ok(words >= 350 && words <= 500, `prompt has ${words} words`);
	assert.ok(prompt.endsWith("Task: "));
});

it("lets the coordinator fan out to several independent subagents, one remaining the default", () => {
	const prompt = spawnPrompt(model, 300);
	assert.ok(
		prompt.includes(
			"delegate it to one subagent on this model, or several when the plan splits into independent parts",
		),
	);
	assert.ok(prompt.includes("- If several, list name, scope, brief per subagent; parts independent."));
	assert.ok(prompt.includes("Unique name, one brief per subagent."));
	assert.ok(prompt.includes("disjoint file scopes — never two subagents on the same files"));
	assert.ok(prompt.includes("await Promise.all of spawn({ wait: true, schema }) in one script"));
	assert.ok(prompt.includes("or spawn all and end the turn — answers arrive as messages"));
	assert.ok(prompt.includes("Mark each subagent's AC"));
	assert.ok(prompt.includes("Send corrections to that subagent, by its name"));
	assert.ok(prompt.includes("update({ name, model })"));
	assert.ok(prompt.includes("pi__subagents__tools__stop({ name, archive: true }) for each, by name"));
	assert.ok(prompt.includes("check each, by name, with pi__subagents__tools__answer({ name })"));
	const off = spawnPrompt(model, 0);
	assert.ok(off.includes("or several when the plan splits into independent parts"));
	assert.ok(!off.includes("HEARTBEAT"));
});

it("uses the revision rounds picked, singular for one, keeping the prompt's invariants", () => {
	assert.equal(DEFAULT_ROUNDS, 2);
	assert.deepEqual([...ROUND_CHOICES], [1, 2, 3, 4]);
	assert.ok(spawnPrompt(model, 300).includes("4. ITERATE — max 2 revision rounds"));
	assert.ok(spawnPrompt(model, 300, 3).includes("4. ITERATE — max 3 revision rounds"));
	assert.ok(spawnPrompt(model, 300, 1).includes("4. ITERATE — max 1 revision round"));
	assert.ok(!spawnPrompt(model, 300, 1).includes("max 1 revision rounds"));
	for (const rounds of ROUND_CHOICES) {
		const prompt = spawnPrompt(model, 300, rounds);
		assert.ok(prompt.startsWith(PROMPT_START));
		assert.ok(prompt.endsWith("Task: "));
		assert.equal(prompt.split(TASK_MARK).length, 2, `exactly one Task mark for ${rounds} rounds`);
		assert.ok(prompt.includes(`max ${rounds} revision ${rounds === 1 ? "round" : "rounds"}`));
		const words = prompt.split(/\s+/).filter((word) => word.length > 0).length;
		assert.ok(words < 600, `prompt has ${words} words`);
	}
	const three = spawnPrompt(model, 300, 3);
	assert.equal(promptPrefixOf(`${three}do the thing`), three);
});

it("leaves the heartbeat out when it is off", () => {
	const prompt = spawnPrompt(model, 0);
	assert.ok(!prompt.includes("HEARTBEAT"));
	assert.ok(!prompt.includes("Heartbeat"));
	assert.ok(!prompt.includes("5 minutes"));
	assert.ok(prompt.startsWith(PROMPT_START));
	assert.ok(prompt.endsWith("Task: "));
});

it("says heartbeats in words", () => {
	assert.equal(heartbeatWords(60), "1 minute");
	assert.equal(heartbeatWords(300), "5 minutes");
	assert.equal(heartbeatWords(90), "90 seconds");
	assert.equal(heartbeatWords(1), "1 second");
});

it("offers a heartbeat of 5 minutes by default, with an off choice", () => {
	assert.ok(HEARTBEAT_CHOICES.includes(300));
	assert.ok(HEARTBEAT_CHOICES.includes(0));
	assert.ok(HEARTBEAT_CHOICES.includes(60));
});

it("picks a thinking level the model runs at, medium first", () => {
	assert.equal(defaultThinking(["off", "low", "medium", "high"]), "medium");
	assert.equal(defaultThinking(["off", "low"]), "low");
	assert.equal(defaultThinking(["off"]), "off");
	assert.equal(defaultThinking(["high", "xhigh"]), "high");
	assert.equal(defaultThinking([]), "off");
});

it("finds models by name, id or provider, every word", () => {
	const info = { name: "Muse Glimmer 1.5 30B oQ4e", model: "Muse-Glimmer-1.5-30B-oQ4e" };
	assert.equal(matchesQuery(info, "omlx", "glimmer"), true);
	assert.equal(matchesQuery(info, "omlx", "omlx 30b"), true);
	assert.equal(matchesQuery(info, "omlx", "gl15"), true);
	assert.equal(matchesQuery(info, "omlx", "claude"), false);
	assert.equal(matchesQuery(info, "omlx", "glimmer claude"), false);
});

it("finds the prompt prefix a wrapped message starts with, and splits it off", () => {
	const prefix = spawnPrompt(model, 300);
	const text = `${prefix}List the files in src/.`;
	assert.equal(promptPrefixOf(text), prefix);
	assert.equal(promptPrefixOf(text)?.startsWith(PROMPT_START), true);
	assert.deepEqual(splitPrompt(text), { prefix, rest: "List the files in src/." });
	const off = spawnPrompt(model, 0);
	assert.equal(promptPrefixOf(`${off}do the thing`), off);
	assert.deepEqual(splitPrompt(`${off}do the thing`), { prefix: off, rest: "do the thing" });
	assert.deepEqual(splitPrompt(off), { prefix: off, rest: "" });
});

it("sees no prompt without its opening or its Task line", () => {
	assert.equal(promptPrefixOf("List the files in src/."), undefined);
	assert.equal(promptPrefixOf("Use another tool for the task below on x."), undefined);
	assert.equal(promptPrefixOf(`${PROMPT_START}x.\n\nnot a task`), undefined);
	assert.deepEqual(splitPrompt("plain words"), { prefix: undefined, rest: "plain words" });
});

it("uses the thinking level picked where the model runs at it, else the model's default", () => {
	const levels = ["off", "low", "medium", "high", "xhigh"] as const;
	assert.equal(offeredThinking(levels, "xhigh"), "xhigh");
	assert.equal(offeredThinking(levels, "off"), "off");
	// Chosen for another model (or before one was picked): the model's default.
	assert.equal(offeredThinking(levels, "max"), "medium");
	assert.equal(offeredThinking(levels, null), "medium");
	assert.equal(offeredThinking(levels, undefined), "medium");
	assert.equal(offeredThinking(["off", "minimal"], "high"), "minimal");
});

it("dims the packing suffix of a model's name", () => {
	assert.deepEqual(splitModelName("Muse Glimmer 1.5 30B oQ4e"), { main: "Muse Glimmer 1.5 30B", suffix: "oQ4e" });
	assert.deepEqual(splitModelName("Qwen4 35B A3B oQ4e MTP"), { main: "Qwen4 35B", suffix: "A3B oQ4e MTP" });
	assert.deepEqual(splitModelName("NemoChonk Nano 95B A7B Preview oQ3e MTP"), {
		main: "NemoChonk Nano 95B",
		suffix: "A7B Preview oQ3e MTP",
	});
	assert.deepEqual(splitModelName("GLM 5.4"), { main: "GLM 5.4", suffix: "" });
	assert.deepEqual(splitModelName("Meta: Muse Glimmer 30B (batch)"), {
		main: "Meta: Muse Glimmer 30B",
		suffix: "(batch)",
	});
});

it("says a context window shortly", () => {
	assert.equal(contextTag(131_072), "128K");
	assert.equal(contextTag(528_814), "516K");
	assert.equal(contextTag(1_048_576), "1M");
	assert.equal(contextTag(0), "");
});

it("lists Off first among the heartbeat choices", () => {
	assert.equal(HEARTBEAT_CHOICES[0], 0);
	assert.deepEqual([...HEARTBEAT_CHOICES].slice(1), [60, 300, 900, 1800]);
});

it("leaves packing and serving tokens out of the armed chip's model name, keeping the architecture tag", () => {
	assert.equal(shortModelName("Muse Glimmer 1.5 30B oQ4e"), "Muse Glimmer 1.5 30B");
	assert.equal(shortModelName("Qwen4 35B A3B oQ4e MTP"), "Qwen4 35B A3B");
	assert.equal(shortModelName("NemoChonk Nano 95B A7B Preview oQ3e MTP"), "NemoChonk Nano 95B A7B");
	assert.equal(shortModelName("GLM 5.4"), "GLM 5.4");
	assert.equal(shortModelName("Meta: Muse Glimmer 30B (batch)"), "Meta: Muse Glimmer 30B");
});

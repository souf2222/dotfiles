// Tests for the prompt builder in ../prompt.ts: the protocol's invariants (blind judges, frozen benchmark, ledger
// outside judged trees, best round final, honest report), the pure helpers around it, and the soft length budget
// that reports over-budget councils and fails only above 10,000 chars.
import assert from "node:assert/strict";
import { it } from "node:test";
import { ASPECTS as CATALOG_ASPECTS, generalDefinition } from "../aspects.ts";
import {
	ASPECT_IDS,
	ASPECTS,
	armBlocker,
	aspectById,
	type CouncilConfig,
	type CouncilJudge,
	chipSummary,
	clampJudges,
	clampPassScore,
	clampRounds,
	councilPrompt,
	DEFAULT_JUDGES,
	DEFAULT_PASS_SCORE,
	DEFAULT_ROUNDS,
	defaultAspectFor,
	duplicateJudges,
	firstEmptyJudge,
	formatScore,
	judgeChoice,
	judgeKey,
	MAX_JUDGES,
	MAX_ROUNDS,
} from "../prompt.ts";

const muse: CouncilJudge = {
	provider: "87432fca-d57f-578d-9e5d-6ee81bde7de1",
	providerName: "omlx",
	model: "Muse-Glimmer-1.5-30B-oQ4e",
	modelName: "Muse Glimmer 1.5 30B oQ4e",
	thinking: "xhigh",
	aspect: "correctness",
};

const qwen: CouncilJudge = {
	provider: "openrouter",
	providerName: "OpenRouter",
	model: "qwen/qwen4-35b-a3b",
	modelName: "Qwen4 35B A3B",
	thinking: "medium",
	aspect: "speed",
};

const claude: CouncilJudge = {
	provider: "openrouter",
	providerName: "OpenRouter",
	model: "anthropic/claude-sonnet-5",
	modelName: "Claude Sonnet 5",
	thinking: "high",
	aspect: "design",
};

/** The panel's default 3-judge council: correctness, security, accessibility — one judge each. */
const defaultJudges: readonly CouncilJudge[] = [
	{ ...muse, aspect: "correctness" },
	{ ...qwen, aspect: "security" },
	{ ...claude, aspect: "a11y" },
];

const generalJudge: CouncilJudge = { ...muse, aspect: "general" };

const eightJudges: readonly CouncilJudge[] = Array.from({ length: 8 }, (_, at) => ({
	...claude,
	model: `anthropic/claude-sonnet-5-${at}`,
	aspect: defaultAspectFor(at, 8),
}));

function build(judges: readonly CouncilJudge[], extra: Partial<CouncilConfig> = {}): string {
	return councilPrompt({ judges, rounds: 8, passScore: 9.5, ...extra });
}

it("builds the prompt with the judges, rounds and pass score", () => {
	const prompt = build(defaultJudges);
	assert.ok(prompt.startsWith("Run a council on the goal in this message."));
	assert.ok(
		prompt.includes(
			'- Judge 1: {"provider":"87432fca-d57f-578d-9e5d-6ee81bde7de1","model":"Muse-Glimmer-1.5-30B-oQ4e","thinking":"xhigh"}',
		),
	);
	assert.ok(prompt.includes('- Judge 2: {"provider":"openrouter","model":"qwen/qwen4-35b-a3b","thinking":"medium"}'));
	assert.ok(prompt.includes("Judges: 3 different models."));
	assert.ok(prompt.includes("Rounds: at most 8 rounds. Pass score: every judge gives at least 9.5 out of 10."));
});

it("uses singular words for one judge and one round", () => {
	const prompt = build([muse], { rounds: 1, passScore: 10 });
	assert.ok(prompt.includes("Judge: 1 model."));
	assert.ok(!prompt.includes("Judges: 1"));
	assert.ok(prompt.includes("Rounds: at most 1 round."));
	assert.ok(prompt.includes("at least 10 out of 10"));
});

it("spawns each judge read-only and once, through a real JSON Schema verdict", () => {
	const prompt = build(defaultJudges);
	assert.ok(
		prompt.includes(
			'Spawn each with pi__subagents__tools__spawn, model as given, once: true, tools: ["read", "bash"], schema below.',
		),
	);
	const schemaText = /Verdict schema \(spawn's schema argument\): (\{.*\})/.exec(prompt)?.[1];
	assert.ok(schemaText, "the prompt carries the verdict schema as JSON");
	const schema = JSON.parse(schemaText) as {
		properties: Record<string, unknown>;
		required: string[];
	};
	assert.deepEqual(schema.required, ["score", "findings", "evidence", "untested", "feedback", "aspectPresent"]);
	assert.deepEqual(Object.keys(schema.properties), [
		"score",
		"findings",
		"evidence",
		"untested",
		"feedback",
		"aspectPresent",
	]);
	const score = schema.properties.score as { multipleOf: number; minimum: number; maximum: number };
	assert.equal(score.multipleOf, 0.5);
	assert.equal(score.minimum, 0);
	assert.equal(score.maximum, 10);
	// AC2: the schema enforces non-empty strings and a 0-based integer line; no prose needs to repeat it.
	const findings = schema.properties.findings as {
		items: { properties: Record<string, { minLength?: number; minimum?: number }> };
	};
	assert.equal(findings.items.properties.file?.minLength, 1);
	assert.equal(findings.items.properties.issue?.minLength, 1);
	assert.equal(findings.items.properties.fix?.minLength, 1);
	assert.equal(findings.items.properties.line?.minimum, 0);
	const evidence = schema.properties.evidence as { minItems: number; items: { minLength: number } };
	assert.equal(evidence.minItems, 1);
	assert.equal(evidence.items.minLength, 1);
	assert.equal((schema.properties.untested as { minLength: number }).minLength, 1);
	assert.equal((schema.properties.feedback as { minLength: number }).minLength, 1);
	assert.ok(!prompt.includes("no empty strings"));
	// No measured aspect, no cold/warm in the schema.
	assert.ok(!schemaText.includes('"cold"'));
	// With a speed judge, cold/warm appear.
	const measured = build([qwen]);
	assert.ok(measured.includes('"cold":{"type":"number"},"warm":{"type":"number"}'));
});

it("keeps the contract's invariants: baseline first, blind read-only judges, ledger outside, best round final", () => {
	const prompt = build(defaultJudges);
	// Order: Phase 0 before the rounds, then the final gates and the report.
	assert.ok(prompt.indexOf("Phase 0, before any change") < prompt.indexOf("Each round"));
	assert.ok(prompt.indexOf("Each round") < prompt.indexOf("Phase 2:"));
	assert.ok(prompt.indexOf("Phase 2:") < prompt.indexOf("Phase 3:"));
	// Final gates and the honest report.
	assert.ok(prompt.includes("typecheck, tests, browser tests"));
	assert.ok(prompt.includes("on the final tree and the starting commit — only new failures block"));
	assert.ok(prompt.includes("what was not verified"));
	assert.ok(prompt.includes("Never claim an unmeasured target."));
	// Judges feed back: findings and open feedback reach the coordinator, the next worker, and the report.
	assert.ok(prompt.includes("findings: every real defect"));
	assert.ok(prompt.includes("feedback: what would lift the score or help later rounds"));
	assert.ok(prompt.includes("report each round's scores, findings, feedback"));
});

it("records the baseline before any change, stopping on a dirty tree (AC3)", () => {
	for (const prompt of [build(defaultJudges), build([qwen])]) {
		assert.ok(prompt.includes("if `git status --porcelain` shows anything, stop and ask the person."));
		assert.ok(prompt.includes("Record the starting commit and its gate results"));
		assert.ok(prompt.includes("typecheck, tests, browser tests, where the repo has them"));
		assert.ok(prompt.includes("listing failures that already exist"));
		assert.ok(prompt.includes("record the goal's acceptance criteria"));
		assert.ok(prompt.includes("The commit this setup ends on is the baseline."));
		assert.ok(prompt.includes("Every fresh worktree or copy installs dependencies first."));
	}
});

it("spawns exactly one worker subagent per round with only the agreed inputs (AC4)", () => {
	const prompt = build(defaultJudges);
	assert.ok(
		prompt.includes(
			'spawn exactly one worker subagent with pi__subagents__tools__spawn (tools: ["read", "write", "edit", "bash"])',
		),
	);
	// No rendered protocol says "default tools": the worker gets an explicit allowlist, never the session's tools.
	for (const rendered of [
		build(defaultJudges),
		build(defaultJudges, { benchmarkCommand: "npm run benchmark" }),
		build([muse, qwen]),
		build([muse]),
	]) {
		assert.ok(!rendered.includes("default tools"));
	}
	assert.ok(prompt.includes("in a fresh git worktree of the previous round's tree (round 1: the baseline)"));
	assert.ok(
		prompt.includes(
			"Give it only: the goal, the acceptance criteria, the previous commit hash, the previous findings and feedback — never a score.",
		),
	);
	assert.ok(
		prompt.includes(
			"keeps behavior and public API unchanged unless the goal permits, and lists any behavior or API change",
		),
	);
	assert.ok(
		prompt.includes(
			"It installs dependencies first, commits, and returns its commit hash and a change summary, plus its cold and warm numbers when a benchmark exists",
		),
	);
	assert.ok(prompt.includes("No change: retry once, then end the rounds."));
	// The benchmark command joins the worker's inputs only when a benchmark exists: a given command or a measured judge.
	assert.ok(!prompt.includes("the benchmark command (the given one, or the one built in Phase 0)"));
	assert.ok(
		build([muse, qwen]).includes(
			"the previous findings and feedback, and the benchmark command (the given one, or the one built in Phase 0) — never a score",
		),
	);
	assert.ok(
		build(defaultJudges, { benchmarkCommand: "npm run benchmark" }).includes(
			"the previous findings and feedback, and the benchmark command (the given one, or the one built in Phase 0) — never a score",
		),
	);
});

it("spawns judges in parallel, blind, reading both diffs (AC5)", () => {
	const prompt = build(defaultJudges);
	assert.ok(prompt.includes("spawn all judges in parallel, fresh every round and blind"));
	assert.ok(
		prompt.includes(
			"the goal, the acceptance criteria, the round's, the previous and the baseline commit hashes, its rubric lines, these rules, the schema",
		),
	);
	assert.ok(prompt.includes("never an earlier score or verdict, the pass score, or the worker's numbers or summary"));
	// The diff and temporary-copy rules are judge rules, after the schema — written to the judge, not the coordinator.
	assert.ok(prompt.indexOf("Measure in a temporary copy") > prompt.indexOf("Verdict schema"));
	assert.ok(
		prompt.includes(
			"Measure in a temporary copy. Read both diffs (`git diff <baseline>..<round>` and `git diff <previous>..<round>`).",
		),
	);
	assert.ok(!prompt.includes("Read-only; measure in a temporary copy"));
	assert.ok(
		prompt.includes(
			"retry that judge once; a scored verdict stands; an incomplete round counts against the cap and can never be the best round.",
		),
	);
});

it("seats a General judge on every non-measured rubric, performance from code only (AC6)", () => {
	const lone = build([generalJudge]);
	for (const aspect of ASPECTS.filter((each) => !each.measured)) {
		assert.ok(lone.includes(`- ${aspect.label}: `), `lone General carries the ${aspect.id} rubric untagged`);
	}
	assert.ok(!lone.includes("- Performance:"), "lone General does not get the measured Performance rubric");
	assert.ok(
		lone.includes("General judges judge performance only from defects visible in the code, never by measuring."),
	);
	const mixed = build([generalJudge, claude]);
	assert.ok(mixed.includes("- Tests [judge 1]: "), "mixed General carries an unseated rubric tagged with its number");
	assert.ok(
		mixed.includes("General judges judge performance only from defects visible in the code, never by measuring."),
	);
});

it("keeps the ledger outside judged trees and records the round (AC7)", () => {
	const prompt = build(defaultJudges);
	assert.ok(prompt.includes("Ledger: keep it outside every judged tree."));
	assert.ok(prompt.includes("Record the worker commit, every score and aspectPresent, whether the round is complete"));
	assert.ok(
		!prompt.includes("the worker's cold and warm next to the baseline"),
		"no benchmark, no worker numbers in the ledger",
	);
	assert.ok(build([qwen]).includes("and the worker's cold and warm next to the baseline"));
});

it("picks the best round by lowest score with present-only tie-breaks (AC8)", () => {
	const prompt = build(defaultJudges);
	assert.ok(prompt.includes("Best round: highest lowest score; its tree is the final tree."));
	assert.ok(
		prompt.includes(
			"Ties go to the smaller spread of scores among judges whose aspect was present, then the higher sum; say how a tie was broken.",
		),
	);
	assert.ok(prompt.includes("No complete round: the baseline is final and the run is unjudged."));
});

it("lets the coordinator order fixes and stop early, without manufacturing a pass (AC9)", () => {
	const prompt = build(defaultJudges);
	assert.ok(prompt.includes("You decide how to order and group fixes."));
	assert.ok(
		prompt.includes(
			"You may stop before the round cap when two rounds in a row do not raise the best lowest score, or only minor findings remain — saying why.",
		),
	);
	assert.ok(
		prompt.includes("Never manufacture a pass: no re-roll on an unchanged tree, no lowered bar, no dropped judge."),
	);
});

it("delivers the best round on a named branch (AC10)", () => {
	const prompt = build(defaultJudges);
	assert.ok(prompt.includes("Delivery: leave the best round on a named branch."));
	assert.ok(
		prompt.includes(
			"Report the branch, the commit and how to merge it; merge into the person's branch only if the goal asks.",
		),
	);
});

it("reports every round and the first/final table without garbled wording (AC11)", () => {
	const prompt = build(defaultJudges);
	assert.ok(prompt.includes("report each round's scores, findings, feedback"));
	assert.ok(prompt.includes("whether the pass score was met"));
	assert.ok(prompt.includes("Give a table of each judge's first and final score with its aspect."));
	assert.ok(prompt.includes("List open findings ordered blocker, major, minor, each with file:line and fix."));
	assert.ok(prompt.includes("Never claim an unmeasured target."));
	assert.ok(!prompt.includes("commits with its hash"));
	assert.ok(!prompt.includes("re-measure that commit"));
	assert.ok(prompt.includes("aspectPresent: true when your aspect is present, false only when it is truly absent."));
	assert.ok(!prompt.includes("aspectPresent: anything in your aspect."));
	const measured = build([muse, qwen]);
	assert.ok(measured.includes("benchmark numbers against the baseline"));
	assert.ok(measured.includes("re-measure the baseline commit"));
});

it("gives every aspect a usable rubric: label, definition and deducts", () => {
	for (const aspect of ASPECTS) {
		const judge: CouncilJudge = { ...muse, aspect: aspect.id };
		const prompt = build([judge]);
		const line = prompt.split("\n").find((each) => each.startsWith(`- ${aspect.label}`));
		assert.ok(line, `${aspect.id} has a rubric line`);
		const definition = aspect.id === "general" ? generalDefinition(false, false) : (aspect.definition ?? "");
		assert.ok(definition.length > 0, `${aspect.id} has a definition`);
		assert.ok(line.includes(definition), `${aspect.id} prints its definition`);
		assert.ok(line.includes(`deduct ${aspect.deducts}.`), `${aspect.id} prints its deducts`);
	}
	// A lone General judge gets its rubric untagged, under the "applies every line below" header.
	const general = build([generalJudge]);
	assert.ok(general.includes("Rubric — a General judge applies every line below:"));
	assert.ok(general.includes("- General: the whole goal: "));
	assert.ok(general.includes("no benchmark is built in this run"));
});

it("tags rubric lines by judge number, and a General judge takes every non-measured rubric", () => {
	const mixed = build([generalJudge, claude]);
	// Judge 2 is Design; Judge 1 (General) applies every non-measured rubric, so Design carries both numbers.
	assert.ok(mixed.includes("- Design [judges 1, 2]: "));
	assert.ok(mixed.includes("- General [judge 1]: "));
	// A measured rubric stays with its measured judge: General never measures.
	const generalAndSpeed = build([generalJudge, qwen]);
	assert.ok(generalAndSpeed.includes("- Performance [judge 2]: "));
	assert.ok(!generalAndSpeed.includes("- Performance [judges 1, 2]"));
	const twoSpeed = build([qwen, { ...qwen, provider: "p2", model: "m2", modelName: "Second speed model" }]);
	assert.ok(twoSpeed.includes("- Performance [judges 1, 2]: "));
});

it("defines absence narrowly: missing things the goal needs are findings, never absence (AC1)", () => {
	const specialist = build([muse]);
	assert.ok(
		specialist.includes(
			"Absent means neither the goal nor the tree gives your aspect anything to judge (for example, Design when there is no UI at all).",
		),
	);
	assert.ok(
		specialist.includes(
			"Missing tests, docs, labels or input checks that the goal needs are findings, never absence.",
		),
	);
	assert.ok(
		specialist.includes(
			"Only when truly absent: say what you checked in evidence, aspectPresent false, score 10, empty findings.",
		),
	);
	// Correctness is not a rendered aspect: no rendered-evidence rule.
	assert.ok(!specialist.includes("Rendered evidence:"));
	// Design, accessibility and general gather rendered evidence.
	for (const aspect of ["design", "a11y", "general"] as const) {
		assert.ok(build([{ ...claude, aspect }]).includes("Rendered evidence:"), `${aspect} gets rendered evidence`);
	}
	assert.ok(specialist.includes("Never invent defects."), "specialist judges never invent defects");
	// A lone General judge never takes the absent-aspect path, but missing things are still findings.
	const lone = build([generalJudge]);
	assert.ok(lone.includes("Never invent defects."), "General judges never invent defects either");
	assert.ok(!lone.includes("Only when truly absent"));
	assert.ok(
		lone.includes("Missing tests, docs, labels or input checks that the goal needs are findings, never absence."),
	);
	assert.ok(lone.includes("General covers the whole goal: never absent."));
	// A mixed council names the general judge as never absent.
	const mixed = build([generalJudge, claude]);
	assert.ok(mixed.includes("General covers the whole goal: never absent."));
});

it("gates the benchmark on a measured aspect or a given command", () => {
	// Default 3-judge council: no measured aspect, no command — no benchmark machinery.
	const plain = build(defaultJudges);
	assert.ok(!plain.includes("Cold = first run"));
	assert.ok(!plain.includes("- Cold:"));
	assert.ok(!plain.includes("Benchmark command:"));
	assert.ok(!plain.includes("Performance judges add cold and warm"));
	assert.ok(!plain.includes("the benchmark command"));
	assert.ok(!plain.includes("frozen"));
	// A command alone: cold/warm are defined and reported, but no judge measures speed.
	const commanded = build(defaultJudges, { benchmarkCommand: "npm run benchmark" });
	assert.ok(commanded.includes("Benchmark command: npm run benchmark"));
	assert.ok(
		commanded.includes("Cold = first run after a fresh production build; warm = median of 3 runs on that build"),
	);
	assert.ok(commanded.includes("Frozen after Phase 0: changing it invalidates the baseline and restarts at round 1."));
	assert.ok(commanded.includes("No judge measures performance: the numbers are reported, never judged."));
	assert.ok(!commanded.includes("Performance judges add cold and warm"));
	// A speed judge without a command: the worker builds and freezes one, with the escape for no measurable path.
	const built = build([muse, qwen]);
	assert.ok(built.includes("Benchmark command: none given — build and freeze one in Phase 0."));
	assert.ok(built.includes("Build and commit a benchmark (or record that the goal has no measurable path)"));
	assert.ok(
		built.includes(
			"Performance judges add cold and warm: their own measurements on the round's build, not the worker's",
		),
	);
	assert.ok(built.includes("No benchmark: say so in evidence, score without cold/warm."));
	assert.ok(built.includes("the benchmark command, its baseline numbers — never an earlier score"));
	// The >10% disagreement re-measure rule needs two speed judges.
	assert.ok(!built.includes(">10% apart"));
	const twoSpeed = build([qwen, { ...qwen, provider: "p2", model: "m2", modelName: "Second speed model" }]);
	assert.ok(twoSpeed.includes("Two Performance judges >10% apart on the same build are re-measured"));
});

it("uses the given benchmark command as given, outer whitespace aside", () => {
	const quoted = build([muse], { benchmarkCommand: '  npm run benchmark --arg "a  b"  ' });
	assert.ok(quoted.includes('Benchmark command: npm run benchmark --arg "a  b"\n'));
});

it("reports over-budget lengths and fails only above 10,000 chars (AC12)", (t) => {
	// Soft budgets: a diagnostic, not a failure. Hard limit: 10,000 chars for any council.
	const eightWithSpeed = eightJudges.map((judge, at) => (at === 1 ? { ...judge, aspect: "speed" as const } : judge));
	const shapes: readonly [string, string, number][] = [
		["default 3-judge", build(defaultJudges), 6000],
		["lone General", build([generalJudge]), 7000],
		[
			"8 judges with Performance and benchmark",
			build(eightWithSpeed, { benchmarkCommand: "npm run benchmark" }),
			9000,
		],
	];
	for (const [label, prompt, budget] of shapes) {
		if (prompt.length > budget) t.diagnostic(`${label} is ${prompt.length} chars, over soft budget ${budget}`);
		assert.ok(prompt.length <= 10_000, `${label} is ${prompt.length} chars, over the 10,000-char hard limit`);
	}
	// Every other shape the panel allows stays under the hard limit too.
	assert.ok(build(eightJudges).length <= 10_000);
	assert.ok(build([muse, qwen, claude]).length <= 10_000);
	assert.ok(build([muse, qwen, claude], { benchmarkCommand: "npm run benchmark" }).length <= 10_000);
});

it("gives the judge's model choice JSON the spawn tool takes", () => {
	assert.equal(
		judgeChoice(muse),
		'{"provider":"87432fca-d57f-578d-9e5d-6ee81bde7de1","model":"Muse-Glimmer-1.5-30B-oQ4e","thinking":"xhigh"}',
	);
});

it("rejects an empty judge list, duplicate judges and more than MAX_JUDGES judges", () => {
	assert.throws(() => councilPrompt({ judges: [], rounds: 1, passScore: 9 }), /at least one judge/);
	assert.throws(
		() => councilPrompt({ judges: [muse, { ...muse, modelName: "Another name" }], rounds: 1, passScore: 9 }),
		/different models/,
	);
	const nine = Array.from({ length: 9 }, (_, at) => ({
		...muse,
		provider: `provider-${at}`,
		model: `model-${at}`,
		modelName: `Model ${at}`,
	}));
	assert.throws(() => councilPrompt({ judges: nine, rounds: 1, passScore: 9 }), /at most 8 judges/);
	assert.ok(build(nine.slice(0, 8)).includes("Judges: 8 different models."));
});

it("clamps judges, rounds and the pass score into their ranges and half-point steps", () => {
	assert.equal(MAX_JUDGES, 8);
	assert.equal(DEFAULT_JUDGES, 3);
	assert.equal(DEFAULT_ROUNDS, 8);
	assert.equal(DEFAULT_PASS_SCORE, 9.5);
	assert.equal(clampJudges(0), 1);
	assert.equal(clampJudges(99), 8);
	assert.equal(clampJudges(3.4), 3);
	assert.equal(clampJudges(Number.NaN), 1);
	assert.equal(clampRounds(-5), 1);
	assert.equal(clampRounds(99), MAX_ROUNDS);
	assert.equal(clampRounds(4.6), 5);
	assert.equal(clampPassScore(-1), 0);
	assert.equal(clampPassScore(11), 10);
	assert.equal(clampPassScore(9.7), 9.5);
	assert.equal(clampPassScore(9.3), 9.5);
	assert.equal(clampPassScore(9.2), 9);
	assert.equal(clampPassScore(Number.NaN), DEFAULT_PASS_SCORE);
	assert.equal(formatScore(9.5), "9.5");
	assert.equal(formatScore(9), "9");
	assert.equal(formatScore(10), "10");
	assert.equal(formatScore(8.5), "8.5");
});

it("finds the first duplicate pair of judges by provider and model id", () => {
	assert.equal(duplicateJudges([muse, qwen, claude]), undefined);
	const copy = { ...muse, modelName: "Another name" };
	assert.deepEqual(duplicateJudges([muse, qwen, copy]), { first: 1, second: 3 });
	assert.deepEqual(duplicateJudges([null, muse, null, copy]), { first: 2, second: 4 });
	assert.equal(duplicateJudges([muse, { ...muse, provider: "openrouter" }]), undefined);
	assert.equal(judgeKey(muse), `${muse.provider}\n${muse.model}`);
});

it("summarizes the council for the armed chip", () => {
	assert.equal(chipSummary(3, 8, 9.5), "3 judges, 8 rounds, 9.5");
	assert.equal(chipSummary(1, 1, 10), "1 judge, 1 round, 10");
});

it("defaults aspects by index: general for one judge, priority list otherwise, duplicates allowed", () => {
	assert.equal(defaultAspectFor(0, 1), "general");
	// Safety gates presentation: security and a11y come before design/UX, so an 8-judge default covers both
	// safety aspects; craft follows (design, UX, architecture, elegance), then tests and docs (rarely blockers).
	// Performance is opt-in, never a default: a default council never builds a benchmark it may not need. The
	// list is every non-measured specialist aspect (nine), so 8 judges seat all of them but the last, docs.
	assert.deepEqual(
		[0, 1, 2].map((at) => defaultAspectFor(at, 3)),
		["correctness", "security", "a11y"],
	);
	assert.deepEqual(
		Array.from({ length: 8 }, (_, at) => defaultAspectFor(at, 8)),
		["correctness", "security", "a11y", "design", "ux", "architecture", "elegance", "tests"],
	);
	for (let count = 2; count <= 8; count += 1) {
		assert.equal(Array.from({ length: count }, (_, at) => defaultAspectFor(at, count)).includes("speed"), false);
	}
	const sameAspect = { ...qwen, aspect: "correctness" as const };
	assert.equal(armBlocker([muse, sameAspect]), undefined);
});

it("blocks arming until every judge has a distinct model, and names the first empty judge", () => {
	assert.deepEqual(armBlocker([muse, null, claude]), { kind: "incomplete", at: 1 });
	const copy = { ...claude, modelName: "Copy of Claude" };
	assert.deepEqual(armBlocker([claude, qwen, copy]), { kind: "duplicate", first: 1, second: 3 });
	assert.equal(armBlocker([muse, qwen, claude]), undefined);
	assert.equal(firstEmptyJudge([muse, qwen]), -1);
});

it("re-exports the aspect catalog by identity, so prompt.ts cannot drift from aspects.ts", () => {
	assert.equal(ASPECTS, CATALOG_ASPECTS);
	assert.deepEqual(
		ASPECT_IDS,
		ASPECTS.map((aspect) => aspect.id),
	);
	assert.equal(aspectById("general")?.definition, undefined);
	assert.equal(aspectById("bogus"), undefined);
});

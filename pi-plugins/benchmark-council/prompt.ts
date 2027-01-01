// The prompt the council mention expands to: a coordinator's brief to run a council — stop on a dirty tree,
// record the baseline before any change, run at most the chosen rounds with the chosen judges (one aspect each),
// keep the best round, then gate and report honestly. Judges are blind (no prior scores, no pass score, no worker
// numbers), read-only and fresh every round; the worker is a subagent in a fresh worktree; the ledger lives outside
// every judged tree, so no judge can read an earlier score. General judges judge performance only from defects
// visible in the code. Length is a soft budget in test/prompt.test.ts (fail only above 10,000 chars). Pure (no
// React), tested in test/prompt.test.ts. The aspect catalog lives in aspects.ts (re-exported here).

import type { ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import { ASPECTS, type AspectId, aspectById, defaultAspectFor, definitionFor, RENDERED_EVIDENCE } from "./aspects.ts";

export {
	ASPECT_IDS,
	ASPECT_PRIORITY,
	ASPECTS,
	type Aspect,
	type AspectId,
	aspectById,
	defaultAspectFor,
	generalDefinition,
} from "./aspects.ts";

/** How many judges the council may have: at least 1, at most 8. */
export const MIN_JUDGES = 1;
export const MAX_JUDGES = 8;
/** The number of judges a council starts at. */
export const DEFAULT_JUDGES = 3;
/** The rounds cap: at least 1, at most 8. */
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 8;
/** The rounds cap a council starts at. */
export const DEFAULT_ROUNDS = 8;
/** The pass score is out of 10, in half-point steps. */
export const MIN_PASS_SCORE = 0;
export const MAX_PASS_SCORE = 10;
export const PASS_SCORE_STEP = 0.5;
/** The pass score a council starts at: 9.5 out of 10. */
export const DEFAULT_PASS_SCORE = 9.5;

/** A judge the prompt names: the model choice the spawn call takes, plus the names people read. */
export type CouncilJudge = {
	readonly provider: string;
	readonly providerName: string;
	readonly model: string;
	readonly modelName: string;
	readonly thinking: ThinkingLevel;
	/** The aspect this judge judges every round (see `ASPECTS`); a judge without one judges by index (`defaultAspectFor`). */
	readonly aspect: AspectId;
};

/** The council settings the prompt is generated from. */
export type CouncilConfig = {
	readonly judges: readonly CouncilJudge[];
	readonly rounds: number;
	readonly passScore: number;
	/** The command that runs the benchmark, when the repository already has one (empty or left out: the worker builds it). */
	readonly benchmarkCommand?: string;
};

/** A number clamped into [min, max], rounded to a whole number. */
function clampInt(value: number, min: number, max: number): number {
	if (!Number.isFinite(value)) return min;
	return Math.min(max, Math.max(min, Math.round(value)));
}

/** The number of judges, clamped into its range. */
export function clampJudges(count: number): number {
	return clampInt(count, MIN_JUDGES, MAX_JUDGES);
}

/** The rounds cap, clamped into its range. */
export function clampRounds(rounds: number): number {
	return clampInt(rounds, MIN_ROUNDS, MAX_ROUNDS);
}

/** The pass score, clamped to 0–10 and snapped to the nearest half point. */
export function clampPassScore(score: number): number {
	if (!Number.isFinite(score)) return DEFAULT_PASS_SCORE;
	const snapped = Math.round(score / PASS_SCORE_STEP) * PASS_SCORE_STEP;
	return Math.min(MAX_PASS_SCORE, Math.max(MIN_PASS_SCORE, snapped));
}

/** A score as people read it: "9.5", "9", "10". */
export function formatScore(score: number): string {
	const rounded = Math.round(clampPassScore(score) * 10) / 10;
	return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

/** A judge's identity for distinctness: provider id and model id. */
export function judgeKey(judge: { readonly provider: string; readonly model: string }): string {
	return `${judge.provider}\n${judge.model}`;
}

/**
 * The first duplicate among the judges, if any: the two judge positions (1-based) using the same provider and model.
 * `undefined` when every judge is a different model.
 */
export function duplicateJudges(
	judges: readonly ({ readonly provider: string; readonly model: string } | null)[],
): { readonly first: number; readonly second: number } | undefined {
	const seen = new Map<string, number>();
	for (let at = 0; at < judges.length; at += 1) {
		const judge = judges[at];
		if (judge === null || judge === undefined) continue;
		const key = judgeKey(judge);
		const before = seen.get(key);
		if (before !== undefined) return { first: before + 1, second: at + 1 };
		seen.set(key, at);
	}
	return undefined;
}

/** "judge"/"judges" and "round"/"rounds" for a count. */
function plural(count: number, one: string, many: string): string {
	return count === 1 ? one : many;
}

/** A council's short summary from its numbers: "3 judges, 8 rounds, 9.5". */
export function chipSummary(count: number, rounds: number, passScore: number): string {
	const judges = clampJudges(count);
	const capped = clampRounds(rounds);
	const score = formatScore(passScore);
	return `${judges} ${plural(judges, "judge", "judges")}, ${capped} ${plural(capped, "round", "rounds")}, ${score}`;
}

/** The model choice JSON the spawn tool takes for a judge: provider, model and thinking level. */
export function judgeChoice(judge: CouncilJudge): string {
	return JSON.stringify({ provider: judge.provider, model: judge.model, thinking: judge.thinking });
}

/**
 * The JSON Schema every judge answers through (`spawn`'s `schema` takes a JSON Schema of an object, not a name;
 * nested objects are checked as for every tool). One schema for all aspects: `findings` carries every defect with
 * its severity, file, line, issue and fix; `cold`/`warm` are optional and appear only when a judge takes a measured
 * aspect, where the measured judge returns its own measurements on the round's build. `evidence` cites what the
 * judge actually ran or read, `untested` names the thing in the judge's aspect it could not verify, `feedback`
 * is the judge's open advice to the coordinator (what would lift the score, what the next round should know), and
 * `aspectPresent` records whether the round's tree has anything in the judge's aspect (so the absent-aspect rule
 * reads the field instead of trusting prose). `score` carries `multipleOf: 0.5` so half-point steps are enforced
 * by the schema, and the schema enforces non-empty strings: `evidence` needs at least one item, and `evidence`
 * items, `untested`, `feedback`, and findings `file`, `issue` and `fix` carry `minLength: 1`; a finding's `line`
 * is an integer with `minimum: 0` (0 = whole file).
 */
function verdictSchema(measured: boolean): string {
	return JSON.stringify({
		type: "object",
		properties: {
			score: { type: "number", minimum: 0, maximum: 10, multipleOf: 0.5 },
			findings: {
				type: "array",
				items: {
					type: "object",
					properties: {
						severity: { enum: ["blocker", "major", "minor"] },
						file: { type: "string", minLength: 1 },
						line: { type: "integer", minimum: 0 },
						issue: { type: "string", minLength: 1 },
						fix: { type: "string", minLength: 1 },
					},
					required: ["severity", "file", "line", "issue", "fix"],
				},
			},
			evidence: { type: "array", items: { type: "string", minLength: 1 }, minItems: 1 },
			untested: { type: "string", minLength: 1 },
			feedback: { type: "string", minLength: 1 },
			aspectPresent: { type: "boolean" },
			...(measured ? { cold: { type: "number" }, warm: { type: "number" } } : {}),
		},
		required: ["score", "findings", "evidence", "untested", "feedback", "aspectPresent"],
	});
}

/** The judge-number tag a rubric line carries: `[judge 1]` for one judge, `[judges 1, 3]` for several, so a
 * mixed council never hands a judge a rubric written for another aspect. */
function rubricTag(numbers: readonly number[]): string {
	return numbers.length === 1 ? ` [judge ${numbers[0]}]` : ` [judges ${numbers.join(", ")}]`;
}

/**
 * The protocol the armed council's mention expands to: the council contract, with the chosen judges, their
 * aspects, rounds cap, pass score and benchmark command filled in. One skeleton for every configuration; conditionals fire only where a sentence would otherwise be
 * false (a benchmark, a measured judge, rendered evidence).
 */
export function councilPrompt(config: CouncilConfig): string {
	// A council needs at least one judge, at most MAX_JUDGES, and the prompt promises "different models", so all
	// three are enforced here rather than trusted to the caller: an empty list, an over-cap list or a duplicate
	// makes the prompt's claims false (the chip summary clamps to the cap, the prompt must not claim more).
	if (config.judges.length === 0) {
		throw new Error("councilPrompt requires at least one judge");
	}
	if (config.judges.length > MAX_JUDGES) {
		throw new Error(`councilPrompt requires at most ${MAX_JUDGES} judges`);
	}
	const duplicate = duplicateJudges(config.judges);
	if (duplicate !== undefined) {
		throw new Error(
			`councilPrompt judges must be different models: judges ${duplicate.first} and ${duplicate.second} share a provider and model`,
		);
	}
	const rounds = clampRounds(config.rounds);
	const score = formatScore(config.passScore);
	const judges = config.judges;
	const count = judges.length;
	// The command is used as given, outer whitespace aside.
	const command = (config.benchmarkCommand ?? "").trim();
	// A judge's aspect is always a catalog entry: its stored aspect, else the default by index. The second lookup
	// cannot miss — `defaultAspectFor` only returns catalog ids — so the fallback is the catalog's general entry,
	// never a made-up rubric.
	const aspects = judges.map(
		(judge, at) => aspectById(judge.aspect) ?? aspectById(defaultAspectFor(at, count)) ?? ASPECTS[0]!,
	);
	// Every cold/warm sentence derives from the catalog's `measured` flag, not from the aspect id: a future
	// measured aspect takes the benchmark path and the cold/warm prose together.
	const measuredAspects = [
		...new Map(aspects.filter((aspect) => aspect.measured).map((aspect) => [aspect.id, aspect])).values(),
	];
	const measuredJudgeCount = aspects.filter((aspect) => aspect.measured).length;
	const hasMeasured = measuredAspects.length > 0;
	const hasBenchmark = command !== "" || hasMeasured;
	const measuredLabelList = measuredAspects.map((aspect) => aspect.label).join(" or ");
	const measuredPlural = `${measuredLabelList} judges`;
	const judgeLines = judges.map((judge, at) => `- Judge ${at + 1}: ${judgeChoice(judge)}`);
	// One rubric line per distinct aspect in the run, tagged with the judge number(s) that apply it. A general
	// judge applies every non-measured rubric (so those lines carry its number too); measured rubrics stay with
	// their measured judges only.
	const judgeNumbersFor = (aspectId: AspectId): number[] =>
		aspects.flatMap((aspect, at) => (aspect.id === aspectId ? [at + 1] : []));
	const generalJudgeNumbers = judgeNumbersFor("general");
	const hasGeneral = generalJudgeNumbers.length > 0;
	const onlyGeneral = hasGeneral && aspects.every((aspect) => aspect.id === "general");
	// With a General judge seated, every non-measured aspect gets a rubric line (tagged with the General
	// judge's number when other judges exist); measured rubrics stay with their measured judges only.
	const distinctAspects = ASPECTS.filter((aspect) => aspects.some((each) => each.id === aspect.id));
	const rubricAspects = hasGeneral
		? ASPECTS.filter((aspect) => !aspect.measured || aspects.some((each) => each.id === aspect.id))
		: distinctAspects;
	const rubricLines = rubricAspects.map((aspect) => {
		const numbers = aspect.measured
			? judgeNumbersFor(aspect.id)
			: [...new Set([...judgeNumbersFor(aspect.id), ...generalJudgeNumbers])].sort((a, b) => a - b);
		const tag = onlyGeneral ? "" : rubricTag(numbers);
		return `- ${aspect.label}${tag}: ${definitionFor(aspect, hasBenchmark, hasMeasured)}; deduct ${aspect.deducts}.`;
	});
	const rubricHeader = onlyGeneral
		? "Rubric — a General judge applies every line below:"
		: "Rubrics, fixed per judge — apply yours:";
	// Rendered-evidence aspects present, from the catalog's `rendered` flag, for the image sentence.
	const renderedPresent = [
		...new Map(aspects.filter((aspect) => aspect.rendered).map((aspect) => [aspect.id, aspect])).values(),
	];
	// Absence is narrow: neither the goal nor the tree gives the aspect anything to judge. Missing things the
	// goal needs are findings, never absence. A General judge's aspect is the whole goal: never absent.
	const absentRule = onlyGeneral
		? ` Missing tests, docs, labels or input checks that the goal needs are findings, never absence. General covers the whole goal: never absent. Never invent defects.`
		: ` Absent means neither the goal nor the tree gives your aspect anything to judge (for example, Design when there is no UI at all). Missing tests, docs, labels or input checks that the goal needs are findings, never absence. Only when truly absent: say what you checked in evidence, aspectPresent false, score 10, empty findings. Never invent defects.${hasGeneral ? " General covers the whole goal: never absent." : ""}`;
	const renderedRule =
		renderedPresent.length > 0
			? ` Rendered evidence: ${RENDERED_EVIDENCE}, read with read; say so if none exist.`
			: "";

	const phase0Start =
		"- Phase 0, before any change: if `git status --porcelain` shows anything, stop and ask the person. Record the starting commit and its gate results (typecheck, tests, browser tests, where the repo has them), listing failures that already exist; record the goal's acceptance criteria.";
	const phase0 = hasBenchmark
		? `${phase0Start} ${
				command === ""
					? "Build and commit a benchmark (or record that the goal has no measurable path)"
					: "Use the given benchmark command as-is"
			}. Cold = first run after a fresh production build; warm = median of 3 runs on that build; commit the baseline cold and warm measured in a temporary copy. Frozen after Phase 0: changing it invalidates the baseline and restarts at round 1. The commit this setup ends on is the baseline. Every fresh worktree or copy installs dependencies first.`
		: `${phase0Start} The commit this setup ends on is the baseline. Every fresh worktree or copy installs dependencies first.`;
	const benchmarkLine =
		command !== ""
			? `Benchmark command: ${command}${hasMeasured ? "" : "\nNo judge measures performance: the numbers are reported, never judged."}`
			: hasMeasured
				? "Benchmark command: none given — build and freeze one in Phase 0."
				: "";
	const judgePayload = [
		"the goal",
		"the acceptance criteria",
		"the round's, the previous and the baseline commit hashes",
		"its rubric lines",
		"these rules",
		"the schema",
		...(hasBenchmark ? ["the benchmark command"] : []),
		...(hasMeasured ? ["its baseline numbers"] : []),
	].join(", ");
	const judgeParagraph = `- Then spawn all judges in parallel, fresh every round and blind: each gets only ${judgePayload} — never an earlier score or verdict, the pass score, or the worker's numbers or summary. Read-only. An errored or missing verdict: retry that judge once; a scored verdict stands; an incomplete round counts against the cap and can never be the best round.`;
	const measuredRule = hasMeasured
		? `- ${measuredPlural} add cold and warm: their own measurements on the round's build, not the worker's; >10% off the given baseline → re-measure the baseline commit the same way before reporting a regression.${measuredJudgeCount >= 2 ? ` Two ${measuredLabelList} judges >10% apart on the same build are re-measured before either number is trusted.` : ""} No benchmark: say so in evidence, score without cold/warm.`
		: "";

	const lines = [
		"Run a council on the goal in this message. You coordinate; you never judge your own work.",
		"",
		`${count === 1 ? "Judge: 1 model." : `Judges: ${count} different models.`} Spawn each with pi__subagents__tools__spawn, model as given, once: true, tools: ["read", "bash"], schema below.`,
		...judgeLines,
		rubricHeader,
		...rubricLines,
		...(hasGeneral
			? ["- General judges judge performance only from defects visible in the code, never by measuring."]
			: []),
		`Rounds: at most ${rounds} ${plural(rounds, "round", "rounds")}. Pass score: every judge gives at least ${score} out of 10.`,
		...(benchmarkLine === "" ? [] : [benchmarkLine]),
		"",
		phase0,
		`- Each round, spawn exactly one worker subagent with pi__subagents__tools__spawn (tools: ["read", "write", "edit", "bash"]) in a fresh git worktree of the previous round's tree (round 1: the baseline). Give it only: the goal, the acceptance criteria, the previous commit hash, the previous findings and feedback${hasBenchmark ? ", and the benchmark command (the given one, or the one built in Phase 0)" : ""} — never a score. It keeps behavior and public API unchanged unless the goal permits, and lists any behavior or API change. It installs dependencies first, commits, and returns its commit hash and a change summary, plus its cold and warm numbers when a benchmark exists. No change: retry once, then end the rounds.`,
		judgeParagraph,
		`- Ledger: keep it outside every judged tree. Record the worker commit, every score and aspectPresent, whether the round is complete${hasBenchmark ? ", and the worker's cold and warm next to the baseline" : ""}.`,
		"- Best round: highest lowest score; its tree is the final tree. Ties go to the smaller spread of scores among judges whose aspect was present, then the higher sum; say how a tie was broken. No complete round: the baseline is final and the run is unjudged.",
		"- You decide how to order and group fixes. You may stop before the round cap when two rounds in a row do not raise the best lowest score, or only minor findings remain — saying why. Stop at the pass score or the cap. Never manufacture a pass: no re-roll on an unchanged tree, no lowered bar, no dropped judge.",
		"- Phase 2: typecheck, tests, browser tests (where the repo has them) on the final tree and the starting commit — only new failures block.",
		`- Phase 3: report each round's scores, findings, feedback${hasBenchmark ? " and benchmark numbers against the baseline" : ""}; whether the pass score was met; what was not verified. Give a table of each judge's first and final score with its aspect. List open findings ordered blocker, major, minor, each with file:line and fix. Never claim an unmeasured target.`,
		"- Delivery: leave the best round on a named branch. Report the branch, the commit and how to merge it; merge into the person's branch only if the goal asks.",
		"",
		`Verdict schema (spawn's schema argument): ${verdictSchema(hasMeasured)}`,
		"- Answer through the schema; score strictly: 0-10, 10 = nothing worth improving; deduct real defects by impact; skip nitpicks. findings: every real defect (severity, file, line — 0 = whole file — issue, fix); evidence: what you read or ran; untested: what you could not verify; feedback: what would lift the score or help later rounds; aspectPresent: true when your aspect is present, false only when it is truly absent.",
		"- Read-only. Measure in a temporary copy. Read both diffs (`git diff <baseline>..<round>` and `git diff <previous>..<round>`).",
		...(!absentRule && !renderedRule ? [] : [`-${absentRule}${renderedRule}`]),
		...(measuredRule === "" ? [] : [measuredRule]),
	];
	return lines.join("\n");
}

/** The first judge with no model picked, as a 0-based index (`-1`: every judge has one). */
export function firstEmptyJudge(
	judges: readonly ({ readonly provider: string; readonly model: string } | null)[],
): number {
	return judges.findIndex((judge) => judge === null || judge === undefined);
}

/** Why a council cannot be armed yet: a judge with no model (first such judge), else a duplicate pair. */
export type ArmBlocker =
	| { readonly kind: "incomplete"; readonly at: number }
	| { readonly kind: "duplicate"; readonly first: number; readonly second: number };

/**
 * The blocker that keeps the council from arming (`undefined`: every judge has a distinct model). A missing model
 * blocks before a duplicate, so the footer's click always lands on the first empty judge row.
 */
export function armBlocker(
	judges: readonly ({ readonly provider: string; readonly model: string } | null)[],
): ArmBlocker | undefined {
	const at = firstEmptyJudge(judges);
	if (at !== -1) return { kind: "incomplete", at };
	const duplicate = duplicateJudges(judges);
	return duplicate === undefined ? undefined : { kind: "duplicate", first: duplicate.first, second: duplicate.second };
}

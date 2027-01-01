// The aspect catalog: what each judge judges, fixed for the whole run. Pure (no React, no prompt builder), so
// panel text and the model list can read the catalog without pulling in councilPrompt. prompt.ts re-exports it;
// messages.ts imports it directly. `measured` is true only for `speed` — the only aspect whose verdict needs
// cold/warm measurements — and `rendered` marks the aspects that gather rendered evidence. `general`'s definition
// is never stored: `definitionFor` derives the benchmark-gated variant from the non-measured aspects. The rubric
// text is kept tight on purpose: the prompt has a soft length budget (see test/prompt.test.ts), so each aspect
// carries a short definition and an explicit deduct list, while the shared evidence rule lives once in prompt.ts.
//
// Catalog (11 aspects): `naming` was folded into `architecture` (identifier and file names, readability)
// and `docs` (UI copy that contradicts behavior) — it was the weakest standalone seat and its deducts duplicated
// both. `elegance` is the craft of the code itself (restraint, unity, the codebase's own idiom), never the UI's
// looks — those are `design`. `speed` is labelled "Performance" while keeping its id for stored settings; `a11y`
// keeps its id for the same reason. The catalog is ordered like the defaults: general, safety (correctness,
// security, accessibility), performance (opt-in), craft (design, UX, architecture, elegance), tests, docs — so an
// 8-judge default covers every non-measured specialist aspect but docs, the last seat (still one pick away).

/** What a judge judges: one aspect per judge, fixed for the whole run. `measured` is true only for `speed` — the
 * only aspect whose verdict needs cold/warm measurements. */
export type AspectId =
	| "general"
	| "correctness"
	| "security"
	| "a11y"
	| "speed"
	| "design"
	| "ux"
	| "architecture"
	| "elegance"
	| "tests"
	| "docs";

export type Aspect = {
	readonly id: AspectId;
	readonly label: string;
	/** One line: what the aspect covers. Optional: `general`'s is derived, benchmark-gated, in `definitionFor` —
	 * never stored — so the catalog cannot pin a variant this run does not use. */
	readonly definition?: string;
	/** What deducts from the score on this aspect. */
	readonly deducts: string;
	/** Whether the aspect needs cold/warm measurements (only `speed`). */
	readonly measured: boolean;
	/** Whether the aspect gathers rendered evidence (committed screenshots or PNGs from the repository's own
	 * scripts): `general`, `design`, `ux` and `a11y`. The prompt's rendered-evidence rule derives from this
	 * flag, so a future visual aspect takes rendered evidence without a second edit. */
	readonly rendered: boolean;
};

/** A label as it reads inside a sentence list ("UX" stays uppercase, the rest lowercased). */
export function lowerLabel(label: string): string {
	return label === "UX" ? "UX" : label.toLowerCase();
}

/** Items joined with ", " and a final " and " ("a, b and c"). */
export function joinWithAnd(items: readonly string[]): string {
	if (items.length <= 1) return items[0] ?? "";
	return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** Where rendered evidence comes from, defined once in the judge rules. Rendered aspects' `rendered` flag points
 * at it instead of each carrying its own copy. */
export const RENDERED_EVIDENCE = "screenshots or PNGs from the repo's scripts";

/** Every aspect except `general`, in catalog order. `general` is built from these, so its definition and the
 * worker's allowed-aspect list both derive from this one catalog instead of hand-typed copies. */
const OTHER_ASPECTS: readonly Aspect[] = [
	{
		id: "correctness",
		label: "Correctness",
		definition: "goal behavior and expectations hold",
		deducts: "regressions, broken edge cases, unpermitted behavior/API changes",
		measured: false,
		rendered: false,
	},
	{
		id: "security",
		label: "Security",
		definition: "inputs, secrets, authorization, injection, unsafe defaults",
		deducts: "unvalidated input to a sink, exposed secrets, missing authorization, trusted client values",
		measured: false,
		rendered: false,
	},
	{
		// Id kept from the old catalog for stored settings; the label reads "Accessibility".
		id: "a11y",
		label: "Accessibility",
		definition: "keyboard, focus, semantics, labels, contrast",
		deducts: "traps, missing labels/roles, focus loss, contrast or semantics defects",
		measured: false,
		rendered: true,
	},
	{
		// Id kept from the old catalog for stored settings; the label reads "Performance".
		id: "speed",
		label: "Performance",
		definition: "measured cold and warm on the round's build, against the Phase 0 baseline",
		deducts: "baseline regressions, a missed performance target, numbers that do not reproduce, cherry-picked runs",
		measured: true,
		rendered: false,
	},
	{
		id: "design",
		label: "Design",
		definition: "layout, hierarchy, spacing, typography, color, consistency",
		deducts:
			"hierarchy or spacing breaks, illegible or inconsistent presentation, narrow-width breakage, visual regressions",
		measured: false,
		rendered: true,
	},
	{
		id: "ux",
		label: "UX",
		definition: "navigation, states, feedback, error handling, discoverability",
		deducts:
			"dead ends, missing feedback, confusing flows, error paths that strand the user, unhandled loading or empty states",
		measured: false,
		rendered: true,
	},
	{
		id: "architecture",
		label: "Architecture",
		definition: "structure, boundaries, dependency direction, readability and naming, complexity",
		deducts:
			"leaked abstractions, wrong dependency direction, structure that fights the next change, misleading names",
		measured: false,
		rendered: false,
	},
	{
		id: "elegance",
		label: "Elegance",
		definition: "restraint and unity: the smallest coherent solution that does the job, in the codebase's own idiom",
		deducts:
			"needless ceremony or indirection, duplicated logic, bolted-on parts, cleverness for its own sake, idiom the codebase does not use",
		measured: false,
		rendered: false,
	},
	{
		id: "tests",
		label: "Tests",
		definition: "coverage, meaningful assertions, edge cases",
		deducts:
			"missing coverage of the goal's paths, tautological assertions, tests that would not catch the defect they claim, untested edge cases",
		measured: false,
		rendered: false,
	},
	{
		id: "docs",
		label: "Docs",
		definition: "README, docs, comments and UI copy match what ships",
		deducts: "claims the code does not keep, missing setup or usage, stale examples, copy that contradicts behavior",
		measured: false,
		rendered: false,
	},
];

/** `general`'s definition, built from the non-measured aspects in `OTHER_ASPECTS`. Performance is code-visible
 * only here: never by measurement, and never from recorded numbers. Gated on what this run actually has: with a
 * measured judge, measurement belongs to that judge; with a benchmark command but no measured judge, no judge
 * measures it; without a benchmark, the definition says so instead of pointing at a baseline that was never
 * built. */
export function generalDefinition(hasBenchmark: boolean, hasMeasured = false): string {
	const others = OTHER_ASPECTS.filter((aspect) => !aspect.measured).map((aspect) => lowerLabel(aspect.label));
	const base = `the whole goal: ${joinWithAnd(others)}, and performance only as code-visible defects`;
	if (hasMeasured) {
		return `${base}; only the Performance judge measures performance; recorded numbers are not evidence for General`;
	}
	if (hasBenchmark) {
		return `${base}; no judge measures performance in this run`;
	}
	return `${base}; no benchmark is built in this run`;
}

/** The aspects a judge can take, in catalog order. */
export const ASPECTS: readonly Aspect[] = [
	{
		id: "general",
		label: "General",
		// No stored definition: `definitionFor` derives it from `generalDefinition(hasBenchmark, hasMeasured)`, so a lone
		// general judge gets the benchmark-gated wording this run needs.
		deducts: "any real defect in any of those areas, in proportion to its impact",
		measured: false,
		rendered: true,
	},
	...OTHER_ASPECTS,
];

/** Every aspect id, in catalog order. */
export const ASPECT_IDS: readonly AspectId[] = ASPECTS.map((aspect) => aspect.id);

/** The aspect with this id (`undefined`: no such aspect). */
export function aspectById(id: string | undefined | null): Aspect | undefined {
	return ASPECTS.find((aspect) => aspect.id === id);
}

/** An aspect's definition as this run writes it: `general` is benchmark-gated, the rest are catalog text.
 * Every non-`general` catalog entry carries a definition; the `?? ""` is only for the type, never reached. */
export function definitionFor(aspect: Aspect, hasBenchmark: boolean, hasMeasured: boolean): string {
	return aspect.id === "general" ? generalDefinition(hasBenchmark, hasMeasured) : (aspect.definition ?? "");
}

/**
 * The priority list for multi-judge defaults, by judge index. Correctness and safety gate everything else, so
 * `security` and `a11y` come before presentation (`design`, `ux`). `speed` is not in the list: it is opt-in, so a
 * default council never builds a benchmark it may not need — picking performance by hand opts in. Craft follows
 * (`architecture`, then `elegance`), and tests and docs are last: real defects there, but rarely blockers. The
 * list is a permutation of every non-measured specialist aspect (nine entries for eight judges), so an 8-judge
 * default seats all of them but the last, docs (and `general`, the single-judge default, covers the whole goal);
 * see the permutation test in test/aspects.test.ts.
 */
export const ASPECT_PRIORITY: readonly AspectId[] = [
	"correctness",
	"security",
	"a11y",
	"design",
	"ux",
	"architecture",
	"elegance",
	"tests",
	"docs",
];

/**
 * The aspect a judge defaults to: a single-judge council judges everything (`general`); with more judges, judge
 * `at` (0-based) takes the priority list by index. Duplicate aspects are allowed — distinct *models* are what
 * must differ, not aspects.
 */
export function defaultAspectFor(at: number, count: number): AspectId {
	if (count <= 1) return "general";
	return ASPECT_PRIORITY[Math.min(Math.max(at, 0), ASPECT_PRIORITY.length - 1)] ?? "general";
}

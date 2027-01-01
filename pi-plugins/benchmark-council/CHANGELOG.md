## [Unreleased]

### Added

- An `elegance` aspect (label "Elegance", German "Eleganz"): a judge on the craft of the code itself — restraint and
  unity, the smallest coherent solution that does the job in the codebase's own idiom — never the UI's looks, which
  stay with `design`. Deducts: needless ceremony or indirection, duplicated logic, bolted-on parts, cleverness for
  its own sake, idiom the codebase does not use. Not measured and not rendered (code only). It sits in the craft
  group of the catalog (after `architecture`, before `tests` and `docs`) and at the same place in the multi-judge
  priority list, so an 8-judge default now seats elegance and leaves `docs` as the one specialist seat picked by
  hand. Catalog: 11 aspects; the panel select, German label, plugin.json/package.json descriptions and README
  enumerations follow.

### Changed

- The worker subagent is now spawned with only `read`, `write`, `edit` and `bash` instead of the session's default tools, so it can edit the worktree and run commands without unrelated tools.
  Repository maintenance: the assistant's four commits from the earlier session (subjects starting "Slim prompt", "Judges feed back",
  "Rework the aspect catalog" and "Arm with a council chip") were re-authored from `Pi <pi@local>` to Soufiane Benrqiq
  <soufiane@upawa.com> with `git filter-branch --env-filter` (no remote; hashes change), and the repo's local git config now uses that identity.

- Restored the safeguards lost in the slim prompt pass, in short plain wording, with matching tests and docs.
  The verdict schema now enforces non-empty answers (`evidence` `minItems: 1`; `minLength: 1` on `evidence`
  items, `untested`, `feedback` and findings `file`/`issue`/`fix`; findings `line` an integer with `minimum: 0`)
  instead of prose. Absence is narrow — neither the goal nor the tree gives the aspect anything to judge — so
  missing tests, docs, labels or input checks the goal needs are findings, never a 10/10. Phase 0 stops on a
  dirty tree, records the starting commit's gate results (including pre-existing failures) and the goal's
  acceptance criteria, and defines the baseline as the commit the setup ends on; every fresh worktree or copy
  installs dependencies first. Each round spawns exactly one worker subagent in a fresh worktree with only the
  goal, acceptance criteria, previous hash, findings and feedback (never a score), returning its commit hash,
  change summary and cold/warm when a benchmark exists. Judges are spawned in parallel, fresh and blind, get
  the acceptance criteria, the round's, previous and baseline commit hashes, and read both diffs; an incomplete round counts
  against the cap and can never win. A General judge now gets every non-measured rubric line plus a line
  judging performance only from code-visible defects, never by measuring. The ledger records the worker commit,
  every score and `aspectPresent`, completeness and worker cold/warm next to the baseline; best-round ties break
  on the smaller present-only spread, then the higher sum, saying how. The coordinator may stop early (two
  rounds without raising the best lowest score, or only minor findings remain) and never manufactures a pass;
  the best round is delivered on a named branch, merged only if the goal asks. The report gains benchmark
  numbers against the baseline and a first/final score table per judge. Length is now a soft budget (diagnostic
  over 6,000 / 7,000 / 9,000 chars, fail only above 10,000). Backspace on the armed chip removes the whole chip
  instead of leaving plain `@Council:` text.

- Arming no longer writes the prompt into the text box. It adds a small "Council: 3 judges, 8 rounds, 9.5" chip (a
  mention); the new worker facet expands it into the protocol when the message is sent. The goal is the rest of the
  message. The Goal-marker restriction on the benchmark command is gone with the text prefix.

- Reworked the aspect catalog (11 → 10). `naming` is folded into `architecture` (identifier and file names,
  readability — deducts now include "misleading names") and `docs` (definition and deducts now cover UI copy that
  contradicts behavior); it was the weakest standalone seat and its deducts duplicated both. `speed` is labelled
  "Performance" (id kept for stored settings) and the catalog is ordered by group: general, correctness, security,
  accessibility, performance (opt-in, measured), design, UX, architecture, tests, docs — which is also the panel
  select order. The multi-judge priority list is now every non-measured specialist (correctness, security,
  accessibility, design, UX, architecture, tests, docs), so an 8-judge default covers all of them (before, 8
  judges skipped docs for naming). General's definition, the measured-judge prose ("Performance judges add cold
  and warm"), the no-measured benchmark line, plugin.json/package.json descriptions, the README enumerations and
  the German label ("Leistung") follow. A stored `naming` selection falls back to the default by index through
  the existing tolerant parse. Prompt lengths: 3,786 default, 3,277 lone General, 4,595 with Performance (ceilings
  unchanged).

- Judges feed back explicitly: the verdict schema regains an open `feedback` field (`feedback: what would lift the
  score or help later rounds`) beside `findings`, and the contract passes each round's findings and feedback to the
  next worker (never a score) and reports them in Phase 3. The prompt pays for it by dropping "in half-points",
  "(no judge may read one)", the `evidence` `minItems` and a few connectives, so the default 3-judge prompt is
  3,786 chars (ceilings unchanged: 3,800 / 4,600 / 5,600 / 6,200).

- Slim prompt pass — fewer clauses, more coordinator control. The generated prompt is a contract instead of a
  script: one skeleton per configuration, 3,780 chars for the default 3-judge council (was 13,341), 3,243 for a
  lone General judge (was 16,405), 4,571 for a 3-judge council with a Speed judge, with ceilings enforced in
  `test/prompt.test.ts` (3,800 / 4,600 / 5,600 / 6,200 for the widest cases). The per-aspect `Evidence:` strings and
  the Definitions block are gone (one shared evidence sentence; definitions inline where used); each rubric line
  prints once and is tagged with its judge number(s), a General judge applying every non-measured line; a lone
  General judge gets one untagged rubric list. The verdict schema lost `raise` and its `minLength` constraints
  (605 chars, prose keeps “no empty strings”); the tie-break chain became an invariant (“highest lowest score”) and the ledger location an invariant (“outside every judged tree”); the report's
  first/final table was dropped. Tests rewritten around invariants and ceilings (63 prompt tests → 18).

- Fifth aspect-suitability pass on the generated prompt and the panel. The judge-spawn paragraph now states
  each judge's payload explicitly — the goal, the round's and previous round's commit hashes, the baseline
  commit hash, the benchmark command, the Phase 0 baseline numbers for measured aspects only, its own aspect's
  rubric line, the rendered-evidence paragraph when its aspect is rendered, the absent-aspect rule that
  applies to it, and the verdict-return instructions, nothing else — and every rubric line is tagged with the
  judge number(s) it belongs to, so a mixed council never hands a judge a rubric written for another aspect
  (a general judge is tagged on every non-measured rubric, plus its own code-visible speed bar). The
  rendered-evidence source is defined once in the Definitions block and the four rendered aspects' rubrics
  point at it instead of repeating the clause. The scores ledger now lives on its own branch (or in a sibling
  worktree) of the orchestrator's own checkout, committed once in Phase 3, and the final tree is delivered as
  the best round's commit/branch, so no ledger commit is part of it; stop and report wording is
  measurement-neutral when no benchmark exists, and the speed cold/warm return is qualified "where a
  benchmark exists" in the verdict instructions too. The aspect catalog moved out of `prompt.ts` into
  `aspects.ts` (re-exported), `untested` is aspect-neutral, the absent-aspect rule is scoped to specialists,
  and the Arm label became a non-focusable span so the `role="switch"` is the single control. The model list
  drops its listbox/combobox roles — the star buttons beside each row made a listbox invalid — in favour of a
  plain list of buttons with ↑↓/Enter keyboard handling from the search input. Three stale screenshot captures
  of the superseded panel were removed (see the README's Screenshots section).

- Fourth aspect-suitability pass on the generated prompt. The cold-measurement instruction is now a
  `hasMeasured` fragment, so a council with no measured judge no longer tells judges to run a production build
  and benchmark that Phase 0 never built. A `general` judge now also gets every non-measured aspect's rubric
  (held to the same evidence/deduct bars as a specialist judge), and the diff-inspection sentence names the
  judge that actually covers correctness. The verdict schema gains a required `aspectPresent` boolean: presence
  is machine-readable, the score-10-when-absent rule and the best-round tie-break read the field, and an
  incomplete round now ranks below every complete round (if no round is complete, the baseline is the final tree
  and Phase 3 reports the run as unjudged). The verdict-return instructions are one helper instead of two
  copies. The catalog gains a `rendered` flag (general, design, UX, accessibility) that the image paragraph and
  the absent-aspect example derive from, and `general` no longer stores a dead definition. The panel no longer
  throws when a stored benchmark command carries the Goal marker: the error surfaces in the footer (role="alert")
  with the command field marked invalid, and `activate` keeps the panel open. The panel footer's keyboard hint is
  now only "Esc close"; the ↑↓/⏎ hint moved into the nested model list, where those keys work. Two stale
  screenshots showing superseded benchmark-hint copy were removed (see the README's Screenshots section).

- Third aspect-suitability pass on the generated prompt. One blindness rule now governs worker numbers: they live
  only in the orchestrator's ledger, never in a judged tree (the numbers-only `benchmarks/round-N.json` file is
  gone), and no judge is told to use them as evidence. `general` judges speed only from defects visible in the
  code — never by measurement and never from recorded numbers — with the definition benchmark-gated (no benchmark
  in the run says so, instead of citing a baseline that was never built), and rendered evidence is added to
  `general`'s evidence and named in the image paragraph dynamically. `correctness` inspects the accumulated
  `git diff <baseline>..<round>` (judges get the baseline hash as well as the previous round's), so a persistent
  defect introduced in an earlier round cannot disappear from judging. The benchmark command is used exactly as
  given (outer trim only, internal whitespace preserved; a command carrying the Goal marker is rejected). The
  worker's allowed-aspect list and `general`'s enumeration both derive from the catalog. `councilPrompt` now rejects
  more than 8 judges. Best-round ties break on present judges only, so an absent-aspect 10 cannot pin the spread.
  Empty findings no longer force filler into `untested` — a real untested path is still named whenever one exists.
  Cold/warm prose derives end-to-end from the catalog's `measured` flag (the panel's `hasSpeed` is now
  `hasMeasured`). The stored aspect is tolerant (`opt(str())`) so a renamed aspect id no longer discards all
  remembered settings. Dead code removed: `shortModelName` (the judge row renders `splitModelName`) and
  `councilSummary` and the unused `judge` message keys.


- Second aspect-suitability pass on the generated prompt. Speed is now opt-in: it is out of the multi-judge
  priority defaults (correctness, security, accessibility, design, UX, architecture, tests, naming, docs), so a
  default council never builds a benchmark it may not need; picking speed by hand opts in. Phase 0 gains the
  missing escape: a goal with no measurable performance path builds no benchmark, records that decision, and the
  speed judge scores only what is present, without cold/warm — and the invalid-verdict rule is relaxed to match
  (cold/warm required only where a benchmark exists). The general rubric no longer claims speed from "a
  benchmark's recorded numbers": general judges speed only as defects visible in code or in committed benchmark
  numbers (the Phase 0 baseline and the recorded round numbers), never by measurement. Rounds now accumulate
  explicitly: each round starts from the previous round's tree (round 1: the baseline commit) and the worker is
  given that tree's commit hash, so round N-1's fixes carry forward. The worker's cold/warm numbers have a
  consumer: the ledger records them next to the Phase 0 baseline and Phase 3 reports them against it as a
  measurement comparison (recorded, not judged). The >10% speed-disagreement re-measure rule now needs two or
  more speed judges. Judges measure cold in a temporary copy of the tree, so the write ban holds; an aspect with
  nothing present scores 10 with an empty findings array — an absent aspect is not a defect. The single-judge
  line reads "Judge: 1 model." (was "Judges: 1 different model."). Benchmark gating derives from the aspect's
  `measured` flag, not the id. The panel's English aspect labels are derived from the catalog (only the German
  map is hand-written, typed `Record<AspectId, string>`), and the judge row's accessible name now carries the
  aspect. The plugin id and package name keep the old `benchmark-council` name for stored-settings
  compatibility — see the README's Naming section.
- Aspect-suitability audit of the generated prompt: the multi-judge priority defaults were reordered to
  correctness, security, speed, accessibility, design, UX, architecture, tests, naming, docs (was: correctness,
  speed, design, UX, naming, architecture, tests, docs, accessibility, security), so a 2-judge council no longer
  builds a benchmark by default and an 8-judge council covers both safety aspects instead of naming/docs (speed
  later became opt-in; see the entry above). No aspect id, label, or catalog order changed; only the default by
  index. Per-aspect rubrics tightened where they were unusable or incomplete: `general` no longer claims speed
  without a benchmark (speed only from recorded numbers, never a cold/warm measurement), `correctness` deducts
  unpermitted behavior/API changes, `speed` judges against the Phase 0 baseline and follows the cold/warm
  definitions and deducts missing the goal's stated target, `design`/`ux`/`a11y`/`architecture`/`tests`/`docs`/
  `security` evidence and deducts made concrete (narrow-width breakage, loading/empty states, alternative text,
  traced dependency direction, tests that cannot fail, runnable examples, secrets scans). Judges are told not to
  invent defects for an aspect the goal does not touch.
- Benchmark gating: cold/warm definitions and the >10% speed-disagreement rule now appear only when a benchmark
  exists / a speed judge exists, respectively (the disagreement denominator is now explicit: relative to the
  smaller value); speed judges are given the Phase 0 baseline numbers (blind to worker numbers, as before);
  Phase 0 with a given command uses the existing script as-is instead of building a new one; browser tests are
  gated "where the repo has them".
- Verdict schema tightened (backwards compatible for real verdicts): finding `line` requires `minimum: 0` (0 =
  whole-file or missing-item finding), and all string fields require `minLength: 1` so empty strings cannot stand
  in for evidence; scores are now specified in half-point steps. The Phase 3 table's "final" is clarified as the
  best round's score.

## [0.2.0]

### Changed

- Renamed the display name from "Benchmark council" to **Council** (panel title, `plugin.json` title/description,
  README heading, and the prompt opening `PROMPT_START` is now "Run a council on the goal below."); the plugin id
  `soufiane.benchmark-council` and folder are unchanged, so installs and armed-prefix detection keep working.
- Judges now have an **aspect**: 11 aspects (general, correctness, speed, design, UX, naming, architecture, tests,
  docs, accessibility, security), one per judge, fixed for the whole run. The panel shows an aspect select under
  each judge row (not in the model popover), defaults by index (a single judge: `general`; otherwise the priority
  list correctness, speed, design, UX, naming, architecture, tests, docs, accessibility, security), shows the
  aspect as a tag on the judge row's second line, and remembers it with the judge (stored version stays 1; records
  without an aspect fall back to the default by index). Duplicate aspects are allowed; models must still differ.
  The judge count rises from 5 to 8, and the judge list scrolls inside its max height at desktop and phone widths.
- The generated prompt judges by aspect: a per-aspect rubric, one unified verdict schema
  `{ score, findings: [{ severity, file, line, issue, fix }], evidence, untested, raise, cold?, warm? }` with
  cold/warm required only from speed judges, a worker preservation guard (behavior and public API unchanged unless
  the goal permits it; the worker is fed the previous round's findings, never scores, and returns a change summary
  grouped by aspect), a Phase 0 split (baseline gates always; benchmark build and cold/warm baseline only when a
  speed judge exists or a command was given; freeze only when a benchmark exists), a speed-only disagreement rule,
  and a Phase 3 report with an aspect-column first/final table and a prioritized improvement list. Judges still
  have only `read` and `bash` — no browser or screenshot tool — and the prompt says so, routing design/UX/
  accessibility evidence to code and the repository's own browser tests via `bash`.

- The JUDGES count, ROUNDS cap and the THINKING levels inside the nested judge model list now use the same shared
  segmented control as the "Spawn a subagent" picker, copied into this plugin as `segmented.tsx` (cross-repo imports
  are a build error in Pi Roam): a fixed 5.25 rem label column beside a 36 px track with 4 px inner padding, the
  selected segment a white pill with dark text, hover wash on non-selected segments only, and a focus ring — replacing
  the old `.bc-seg`/`.bc-segb` styling. JUDGES and ROUNDS stay on one row (a `.bc-no-wrap` override keeps the shared
  track from wrapping, segments sharing the row equally); THINKING keeps the shared wrap for long words like
  "Extra high". The council always passes `enabled: true`, so the segments are never disabled. No behavior,
  labels, or aria changes.

- The footer's Arm/Disarm buttons are replaced by a label + switch toggle, like the "Spawn a subagent" picker's
  footer: a clickable "Arm council" text label beside a `role="switch"` button (`aria-checked` bound to armed, knob
  span, 44×24 track / 18 px knob on desktop, 52×30 / 24 px on phones where the row stretches full width under the
  copy). Turning it on still validates on click — an empty or duplicate judge turns the copy red, highlights and
  focuses the offending row, keeps the panel open and leaves the switch off; a valid turn-on inserts the prefix,
  closes the panel and focuses the composer. Turning it off removes the prefix with the panel staying open, and the
  armed copy still reads "Armed — your next message runs it.". No prompt or arming semantics change.

- The panel now matches the subagent picker's grid: the label column is 5.25 rem (as `.ss-option`), so JUDGES, ROUNDS
  and PASS SCORE stretch to the right edge, and ROUNDS 1–8 stay on one row at desktop and phone widths (the benchmark
  command row keeps its full-width layout). Judge rows are two-line picker rows at every width — a number badge and
  the short model name (packing suffix muted) on line 1, the provider in muted text then the chips on line 2 (`[current]`
  first when the judge is the chat model, then context, then `free`), chevron at the trailing edge, long names wrapping
  instead of truncating. The `[current]` chip is now the accent outline (as in the spawner) in the model list and on
  judge rows, and the model list shows the provider muted on phone rows (before the chips), as the spawner does.

- Replaced the title-corner arm switch with a footer action, matching the subagent picker's footer: state copy on the
  left and a primary **Arm council** button on the right ("Disarm" text button while armed), keyboard hints below;
  on a phone the panel is a bottom sheet with the copy over a full-width button and no hints. Arming validates on
  click (the footer's copy turns red, the first empty judge is highlighted and focused, the panel stays open) and
  closes the panel when it arms. The benchmark command row now breaks the label/control grid — label on its own line,
  full-width input below, muted placeholder — segmented controls get 4 pt inner padding, and judge rows show the short
  model name (packing suffixes stripped) with the provider in muted text and a context chip, the full name in the
  tooltip and aria-label.

- Restyled the panel after the "Spawn a subagent" picker: same width, title, uppercase section labels, segmented
  controls, dividers and footer (explanation left, primary **Arm council** right, keyboard hints below), and the same
  model list as a nested popover from each judge row. The armed trigger is now the `👥 3 judges ×` token; Arm validates
  on click (red hint, first empty judge highlighted and focused) instead of disabling the button; the panel is a
  focus-trapped dialog labelled "Benchmark council".

- The generated protocol now borrows Pandacode's council discipline, prompt-only: judges get a real JSON Schema
  verdict (the old prompt referenced a schema that was never defined), one fixed lens each kept every round, blind
  judging (no prior scores, pass score, or worker numbers/diff), a four-dimension evidence-backed rubric, one retry
  for a missing verdict, scored verdicts that stand, and incomplete rounds counting against the cap. The benchmark
  script is frozen after Phase 0, the best round's tree (highest lowest judge score) is restored for the final
  gates, and the report ends with each judge's first and final score.

- Replaced the footer hint and **Arm council** button with a switch beside the **Benchmark council** title: switching
  it on arms (closing the panel and focusing the message), switching it off disarms while the panel stays open, and
  changing a valid setting while armed updates the prompt in place.

## [0.1.0]

### Added

- The council chip in the composer's controls row, with a panel for the number of judges (1–5), one model and thinking
  level per judge (distinct models), the rounds cap (1–8), the pass score on a slider (0–10, half-point steps) and an
  optional benchmark command, all remembered per person and device.
- Arming inserts the generated benchmark-council protocol prompt as plain text at the start of the message: benchmark
  and cold/warm baseline first, behavior unchanged, one worker per round, judges rerunning the benchmark themselves
  with structured verdicts, stop at the pass score or the rounds cap, final gates compared against the last clean
  commit, and an honest report of the best measured result and what was not verified.

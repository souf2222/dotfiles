# Council

A council chip in the composer: pick how many judges the council has (1 to 8), a model, thinking level and aspect
for each judge, the rounds cap, the pass score out of 10 on a slider, and an optional benchmark command — then arm
your message. The composer's own Send sends it, with the council protocol reaching the agent with it.

## What it adds

- **A small council chip** in the composer's controls row — beside Send, inside the field, as tall as the Attach (+)
  button:
  - **Idle**: a small ghost icon and caret, muted, no background; a press opens the panel.
  - **Armed** (the next message runs a council): an accent-tinted token reading `👥 3 judges ×` (the judge count you
    chose), a press reopens the panel with the current values, `×` disarms and returns focus to the message field, and
    Backspace removes the whole chip (no plain `@Council:` text is left behind).
- **The panel**:
  - **Judges**: 1 to 8 (default 3). The judge list scrolls inside the panel when there are many judges.
  - **One model row per judge**: opens the same model list the "Spawn a subagent" picker uses as a nested popover —
    search, the models this composer's agents may use (curated as the model curator lists them: favorites first, hidden
    models left out, stars editing that curation live), dimmed packing suffixes, context/free chips, a `current` tag for
    the chat's model, and the thinking levels the chosen model runs at. Picking fills the row. The row shows the short
    model name with its packing suffix dimmed (e.g. `Muse Glimmer 1.5 30B oQ4e`), the provider in muted text and context/free chips;
    the full name is in the row's tooltip and aria-label. Each judge row is a two-line picker row at every width: a
    number badge and the short model name on line 1 (packing suffix muted), the provider in muted text then the chips
    on line 2 (`[current]` first when the judge is the chat model, then context, then `free`), chevron at the trailing
    edge — long names wrap rather than truncate. Reducing the judge count
    hides rows but keeps their picked models, so going back up restores them. The judges must be different models (by
    provider and model id); arming validates on click — an empty or duplicate judge turns the footer's copy red,
    highlights and focuses the offending row, and keeps the panel open (the button is never disabled).
  - **Aspect per judge**: under each judge row, in the main panel (not in the model popover), a select for the
    aspect that judge judges every round: general, correctness, security, accessibility, performance, design, UX,
    architecture, elegance, tests or docs. Defaults by index — a single judge gets `general`; with more judges the
    priority list (correctness, security, accessibility, design, UX, architecture, elegance, tests, docs) applies
    by judge position — correctness and the safety aspects gate presentation, so an 8-judge default covers both
    security and accessibility; since the list is every non-measured specialist aspect, 8 judges cover every
    seat but the last one, docs (still one pick away by hand).
    `performance` (id `speed`, kept for stored settings) is opt-in: it is never a default, so a default council
    never builds a benchmark it may not need; picking it by hand opts in, and a performance judge on a goal with
    no measurable performance path records that decision instead of measuring. Duplicate aspects are allowed;
    only the models must differ. The aspect is shown as a tag on the judge row's second line and remembered with
    the judge's model. When no judge measures performance, the benchmark-command helper text says a benchmark is
    only built when a measured judge exists or a command is given. `naming` was folded into `architecture`
    (identifier and file names, readability) and `docs` (UI copy that contradicts behavior). `elegance` judges
    the code itself — restraint and unity, the smallest coherent solution that does the job, in the codebase's
    own idiom — never the UI's looks, which stay with `design`.
  - **Rounds**: 1 to 8 (default 8).
  - **Segmented controls**: the judges, rounds and thinking-level pickers are the same shared segmented control as the
    "Spawn a subagent" picker (copied into this plugin as `segmented.tsx`) — a 36 px track with 4 px inner padding,
    the selected segment a white pill with dark text. JUDGES and ROUNDS stay on one row; the thinking levels wrap for
    long words like "Extra high".
  - **Pass score**: 0 to 10 in half-point steps, on a slider (default 9.5), shown as `9.5 / 10`.
  - **Benchmark command** (optional): on its own full-width lines — label, input, then the helper text; left empty
    with a performance judge, the worker builds one in Phase 0 and records its exact command in the repo; given, the
    existing script is used as-is and not replaced; left empty with no performance judge, no benchmark is built. The `npm run benchmark` placeholder is in the muted secondary colour, so
    it never looks like an entered value.
  - **Footer**: state copy on the left, a label + switch toggle on the right (the same pattern as the "Spawn a
    subagent" picker's footer), keyboard hints below. Not armed: the copy says what arming does (or, with a judge
    unpicked, "Pick a model for each judge.") and turning the **Arm council** switch on puts a small council chip at the start of the message and closes the
    panel. The protocol is never in the text box: the chip is a mention that the plugin's worker expands when the
    message is sent, so the agent gets it beside your words (your goal). Arming is one-shot: Send clears the chip with
    the draft. The chip's `×`, the switch or deleting it disarms. On a phone the panel is a bottom sheet: the
    copy sits on one line over a full-width label + switch row, with no keyboard hints.
- **Remembered** per person and device: the number of judges, each judge's model, thinking level and aspect, the
  rounds cap, the pass score and the benchmark command. Settings stored before aspects existed keep working: a judge
  without a stored aspect falls back to the default by index.

## Naming

The plugin is **Council**, but its id (`soufiane.benchmark-council`) and package name (`soufiane-benchmark-council`)
keep the old name on purpose: renaming them would drop stored preferences and break armed-chip detection for
installs already using it. The id is the compatibility surface; the title, panel and prompt say Council.

## The generated prompt

The prompt is a short contract, not a script: it states the invariants and lets the main agent (the coordinator)
decide the mechanics. One skeleton serves every configuration; conditional clauses appear only where a sentence
would otherwise be false (a benchmark, a measured judge, rendered evidence). Length is a soft budget in
`test/prompt.test.ts`: over-budget councils (6,000 chars for the default 3-judge council, 7,000 for a lone
General judge, 9,000 for an 8-judge council with a Performance judge and a benchmark command) are reported with a
diagnostic, and the test fails only above 10,000 chars for any council.

- **Judges**: one model per judge, spawned once with `pi__subagents__tools__spawn`, `tools: ["read", "bash"]`
  and a real JSON Schema verdict: `{ score, findings: [{ severity, file, line, issue, fix }], evidence, untested,
  feedback, aspectPresent, cold?, warm? }`. `cold`/`warm` appear only when a judge takes a measured aspect
  (`performance`); `score` is 0–10 in half-point steps. The schema enforces non-empty answers: `evidence` needs
  at least one item, `evidence` items, `untested`, `feedback`, and findings `file`, `issue` and `fix` carry
  `minLength: 1`, and a finding's `line` is an integer with `minimum: 0`. Each rubric line prints once and is
  tagged with the judge number(s) that apply it — a General judge applies every non-measured line, and a lone
  General judge gets one untagged list. A General judge judges performance only from defects visible in the
  code, never by measuring.
- **Feedback**: a judge's verdict is feedback to the coordinator — structured findings plus an open `feedback`
  field (what would lift the score or help later rounds). Each round's findings and feedback go to the next
  round's worker, with the goal, the acceptance criteria and the previous commit hash (never a score), and are
  reported.
- **Invariants**: Phase 0 comes before any change — if `git status --porcelain` shows anything, stop and ask
  the person. The starting commit and its gate results (typecheck, tests, browser tests, where the repo has
  them, listing failures that already exist) and the goal's acceptance criteria are recorded; the commit the
  setup ends on is the baseline, and every fresh worktree or copy installs dependencies first. A benchmark
  (built only for a Performance judge or a given command, cold = first run after a fresh production build, warm
  = median of 3 runs on that build, baseline measured in a temporary copy) is frozen after Phase 0. Each round
  spawns exactly one worker subagent (`pi__subagents__tools__spawn`, `tools: ["read", "write", "edit", "bash"]` —
  only the tools it needs to edit the worktree and run commands, since it works only in the worktree) in a fresh
  worktree of the previous tree (round 1: the baseline), given only the goal, the acceptance criteria, the
  previous commit hash,
  findings and feedback (never a score), plus the benchmark command when a benchmark exists (the given one, or
  the one built in Phase 0), keeping behavior and public API unchanged unless the goal permits and
  listing any behavior or API change; it returns its commit hash and a change summary, plus cold and warm when
  a benchmark exists, and a no-change worker is retried once before the rounds end. Judges are spawned in
  parallel, fresh every round and blind (no earlier score or verdict, no pass score, no worker numbers or
  summary), read-only, measuring in a temporary copy; each reads the diff against the baseline and against the
  previous round, an errored or missing verdict is retried once, a scored verdict stands, and an incomplete
  round counts against the cap and can never be the best round.
- **Ledger, best round and delivery**: the ledger lives outside every judged tree, recording the worker
  commit, every score and `aspectPresent`, whether the round is complete, and the worker's cold and warm next
  to the baseline when a benchmark exists. Best round = highest lowest score; ties go to the smaller spread of
  scores among judges whose aspect was present, then the higher sum, and the report says how a tie was broken.
  If no round is complete, the baseline is final and the run is unjudged. The coordinator decides how to order
  and group fixes and may stop before the round cap when two rounds in a row do not raise the best lowest score,
  or only minor findings remain, saying why; it stops at the pass score or the cap and never manufactures a
  pass (no re-roll on an unchanged tree, no lowered bar, no dropped judge). The best round is left on a named
  branch; the report gives the branch, the commit and how to merge it, and merges into the person's branch
  only if the goal asks.
- **A missing aspect**: an aspect is absent only when neither the goal nor the tree gives it anything to judge
  (for example, Design when there is no UI at all). Missing tests, docs, labels or input checks that the goal
  needs are findings, never absence. Only when truly absent does a judge say what it checked in evidence, set
  `aspectPresent` false and score 10 with empty findings; a General judge's aspect is the whole goal and is
  never absent. Rendered evidence — committed screenshots, or PNGs from the repo's own scripts — is read with
  `read` (it opens images).
- **Final gates and report**: typecheck, tests and browser tests (where the repo has them) on the final tree and the starting commit —
  only new failures block; the report states each round's scores, findings, feedback and (when they exist)
  benchmark numbers against the baseline, whether the pass score was met, and what was not verified, never
  claims an unmeasured target, gives a table of each judge's first and final score with its aspect, and lists
  the open findings ordered blocker, major, minor with file:line and fix.

## Notes from Pandacode's council

Pandacode's council is enforced by the host (`finish_team` refuses until every reviewer of a complete, current
round reaches the target), so the parts Pi Roam can borrow by prompt are the ones taken here: aspects fixed by
round 1 and reseated every round, blind reviewers (never prior scores or the desired score), a per-aspect rubric
with cited evidence, one retry for a missing verdict, scored seats that stand, and a first-and-final score table. What is deliberately not borrowed: Pandacode's native staleness/change detection
and its merge-danger classification — Pi has no equivalent gate, and a prompt-only version of either would
just be a claim, so the protocol instead records commit hashes and judge disagreement explicitly.

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

## Screenshots

`screenshots/` holds manual captures of the panel from a real Pi session, used as rendered evidence for the
panel's own judging. They are not regenerated by a script: open the panel in a Pi session and capture it
(desktop and phone widths). **The committed captures are from an older build and are not current rendered
evidence**: panel copy, layout, the title, the per-judge aspect selects and the switch footer have changed
since they were taken, so do not cite them as showing the current build — recapture from the current build
before relying on any of them. Four captures read in Round 9 that showed the superseded panel (the old
"Benchmark council" title, no aspect select, the old arm button and hint, and the retired prompt opening)
were deleted rather than recaptured (`03-nested-model-list.png`, `13-desktop-council-grid.png`,
`24-footer-switch-on.png`, `25-phone-switch.png`). Two captures that showed superseded benchmark-hint
copy were removed in Round 5 (`26-council-aspects-desktop.png`, `28-council-aspects-phone.png`); three more
showing the superseded panel (title, judge count, aspect selects, switch footer) were removed in Round 8
(`04-fully-set.png`, `27-aspect-select.png`, `29-eight-judges.png`) — recapture them from the current build
before citing them again.

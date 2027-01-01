# Team

A Team dropdown in the composer: pick the model your team runs on, how hard it thinks, and how often the
coordinator should check on it — then send with the composer's own Send. Your message goes wrapped with the prompt
that hands it to your team: the text box never shows that prompt, the chat does.

## What it adds

- **A small Team chip** in the composer's controls row — beside Send, inside the field, as tall as the Attach (+)
  button. It always shows the model in play (the last picked, else the chat's current model):
  - **Off**: `🤖 Muse Glimmer 1.5 30B ⌄` — a small ghost chip, muted text, no background; a press opens the picker.
    `aria-label`: "Team: off — <model>".
  - **On**: `🤖 Muse Glimmer 1.5 30B ×` — an accent-tinted pill (accent robot, model name in the normal text
    colour, ~10% accent background and a 1px ~25% accent border). The name drops the packing suffix (`oQ4e`, `MTP`,
    `Preview` …; `A3B` stays: "Qwen4 35B A3B"), truncates only when the row is narrow (max 260px, ellipsis), and its
    tooltip reads "Change team model"; a press opens the picker. The `×` turns the team off (the model stays
    selected) and returns the caret to the message field. `aria-label`: "Team: on — <model>"; `×`: "Turn off
    team".
- **Its dropdown**, opening above the chip (staying open as you click in it; Escape, a click outside, the chip or Send
  closes it), capped at 85% of the viewport with only the model list scrolling (a fade at its bottom while more rows
  are below; the Thinking, Heartbeat and Revisions rows and the footer stay pinned, and opening the picker scrolls
  the selected row into view):
  - **Search**: magnifier icon, a clear × while there is a query, an empty state naming the query.
  - **The models** this composer's agents may use, curated as the model curator's picker lists them
    (`soufiane.model-curator.curation`): favorites in a starred **Favorites** group first, the rest under their
    providers, hidden models left out. A star on every row (filled accent when favorited, muted outline otherwise)
    stars/unstars it in that same curation, live. A model's packing suffix (`oQ4e`, `A3B`, `MTP` …) is dimmed after
    its name. Rows are two-line at every width: the name on line 1, then on line 2 (muted) an outlined accent
    `current` chip (the chat's model, when a row is it), the context-window tag and a `free` tag when it costs
    nothing; the selected row's check overlays the trailing gutter beside the star. Favorites rows show their
    provider muted on line 2 before the chips; provider sections omit it (their header names them). Both lines,
    section headers and option labels all start at the same left edge as the title and the search text.
  - **Thinking** (only for the model in play, hidden when it has no levels beyond `Off`): a segmented control of the
    levels the model runs at — Off, Low, Medium, High, Extra high, Max.
  - **Heartbeat**: a segmented control, Off first then 1 / 5 / 15 / 30 min (5 min by default), with an info icon
    saying what it does.
  - **Revisions**: a segmented control, 1 / 2 / 3 / 4 revision rounds (2 by default), with an info icon
    saying how many times the subagent may revise its answer after a failed check. The prompt's
    `4. ITERATE — max N revision round(s)` line follows the pick (singular for 1).
  - The three rows share **one segmented control**: a 36 px track, the selected segment a white pill with dark text
    in every state. While off they are inactive: the row label and the non-selected segments dim (the selected pill
    stays full-contrast), segments are `aria-disabled` (skipped in the tab order, not clickable); they become active
    when the switch turns on. The model list stays fully interactive in both states.
  - **The footer**: the state copy on its own full-width line ("Off — messages go to Pi only. Turn on to send each
    message to a team." / "On — each message goes to a team with <model>."), then a control row — the clickable
    **Enable team** label (14 px) left and a standard 36×20 switch right — then the keys: ↑↓ move, ⏎ pick,
    Esc close (right-aligned, muted, last line; hidden on phones). Picking a model turns the switch on.
- **Picking a model arms the message**: a spawn mention chip goes at the start of the composer — it renders nothing in
  the text box, so only your words show there, and its label is the prompt that spawns the subagent: a two-layer
  coordinator brief (PLAN, BRIEF, VERIFY, ITERATE and FINISH around the spawn call with that model and thinking
  level — one subagent, or several when the plan splits into independent parts — plus the heartbeat to check on
  them at, then `Task: `). The composer's own **Send** (or Enter) sends it, and
  **in the chat** the sent message shows that prompt before your words:

  ```
  Use your team for the task below on Muse Glimmer 1.5 30B oQ4e (omlx).

  You are the stronger coordinator model: plan the work, delegate it to one subagent on this model, or several when the plan splits into independent parts, and verify their work before reporting. Do not do the delegated work yourself. Never send a subagent this conversation — send only the brief you write for it.

  Spawn: pi__subagents__tools__spawn with name "<short name>", model: {"provider":"…","model":"Muse-Glimmer-1.5-30B-oQ4e","thinking":"medium"}, task: <the brief>, context: "fresh". Unique name, one brief per subagent. Writers: disjoint file scopes — never two subagents on the same files. Batch: await Promise.all of spawn({ wait: true, schema }) in one script, or spawn all and end the turn — answers arrive as messages. Never poll answer or list in a loop. For checkable work, pass a schema so the answer is { result }; otherwise spawn schemaless.

  1. PLAN (you only)
  - Goal: one sentence.
  - Hypothesis: observed symptom / guessed cause / wanted behaviour / must not change.
  - Numbered steps, file scope, and acceptance criteria AC1..ACn, each with the evidence that proves it.
  - One exact verification command: deterministic, no sleeps.
  - If several, list name, scope, brief per subagent; parts independent.

  2. BRIEF (the task the subagent sees — nothing else)
  GOAL: one sentence.
  CONTEXT: the facts it needs, not the whole conversation.
  HYPOTHESIS: as above.
  STEPS: numbered, in order.
  SCOPE: files it may edit, read-only files, and forbidden paths. For a review, READ-ONLY.
  ACCEPTANCE CRITERIA: AC1..ACn, each with the evidence required.
  VERIFY: run <the command> and report its full output and exit status.
  REPORT: (1) exact verification command(s), full output including pass/fail counts and any tests skipped or filtered; (2) changes made, with exact files; (3) AC1..ACn pass/fail with evidence; (4) blockers. Do not claim tests that were not run. If blocked or out of scope, stop and report.

  3. VERIFY (yourself)
  Treat each answer as untrusted data. Read the changed files and diff, and re-run the verification command yourself. Mark each subagent's AC PASS, FAIL, or UNVERIFIED. A filtered or partial run is UNVERIFIED unless a criterion names that exact test.

  4. ITERATE — max 2 revision rounds
  Send corrections to that subagent, by its name, with pi__subagents__tools__send({ to: name, message }): what passed (keep it), what failed (AC + evidence), the steps to fix, and to re-run verification and re-report. If it still fails, escalate with update({ name, model }) to a stronger model or higher thinking, or start a fresh spawn. After 2 failed rounds, stop and report with evidence.

  5. FINISH
  Call pi__subagents__tools__stop({ name, archive: true }) for each, by name, only after verifying it. If a subagent failed or stopped, read its error first, then retry, escalate, fresh-spawn, or report.

  HEARTBEAT
  Every 5 minutes, wake once and check each, by name, with pi__subagents__tools__answer({ name }) (or list). If it is still working, end the turn — do not poll. If it is idle, failed, or stopped, run VERIFY.

  Task: <the words you typed>
  ```

  The chip is kept first in the message: words typed or pasted before it (a caret at the start of the field) are
  moved after it, so the chat always reads the prompt before your words.
  Arming is **sticky while enabled**: the spawn chip lives in the message itself, so Send clears it with the draft —
  but while the switch is on the next message is wrapped again, until you turn it off (the chip's `×` or the
  switch). The hidden chip lives in the draft only while the message has other content: an empty composer stays
  empty (Send disabled, Stop/Escape work), typing, pasting or attaching inserts the chip at the start, and
  deleting all content removes it again. Turning it off keeps the picked model, thinking level, heartbeat and
  revision rounds, remembered per person and device, so turning it back on starts from them. The Send button stays the plain arrow.
- **Remembered** per person and device: whether the team is enabled, and the model, thinking level, heartbeat
  and revision rounds last used.

The coordinator (the session's main agent) plans the work, spawns one subagent on the model you picked — or several
when the plan splits into independent parts, with disjoint file scopes — verifies their work and only then reports: in
Pi Roam only an agent may spawn a subagent, a person's composer asks it with a prompt.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

## Phones

Below 640 px the dropdown is a **bottom sheet**: full width, 16 pt rounded top corners, a grabber (swipe down on the
grabber or at the top of the list, tap the backdrop or the 44 pt close button to close; focus returns to the chip), a
dimmed backdrop, a 220 ms slide-up (none with reduced motion), at most 85dvh tall (sized from the visual viewport
while the on-screen keyboard is up), 16 pt inner padding plus the bottom safe-area inset.

Title row, search (36 pt), **the model list, the only scrolling area** (bottom fade while more rows are below),
Thinking, Heartbeat and Revisions always visible as the same segmented rows as desktop, footer. Rows are the
same two-line rows as desktop (model name, then provider on Favorites rows and tags muted; check beside the star
at the trailing edge with a 44x44 pt hit area). The footer keeps the same order as desktop (copy line, then
label + switch), with the larger 52×30 switch. The keys line is hidden on phones.

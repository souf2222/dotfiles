## [0.15.1]

### Fixed

- Fixed sticky provider headers clipping the last row of the group above (e.g. 512K/free tags) at rest.

## [0.15.0]

### Changed

- Renamed Spawn a subagent / Subagent spawner to Team across the picker, chip, footer copy, prompt opening, plugin title and docs; behaviour unchanged.

[0.14.0]

### Changed

- Renamed Corrections to Revisions in the picker, the prompt and the docs; behaviour unchanged.

## [0.13.0]

### Changed

- **Desktop rows now read like the phone sheet**: two-line rows at every width — the model name on line 1, the
  provider label (Favorites rows only) then the `current` chip and tags muted on line 2, both lines starting at
  the panel's left edge. The fixed 8 rem chip column and the single-line `display: contents` meta are gone; the
  check overlays the trailing gutter beside the star instead of sitting in the flow, and the star keeps its small
  glyph with a slightly larger 32 px hit area. The desktop panel narrows from 32 rem to 26 rem (phone-like
  proportions; the 85% viewport cap, the 640–800 px composer-width rule, the segmented controls, the footer and
  the phone sheet are unchanged).

[0.12.0]

### Changed

- **One shared segmented control for Thinking, Heartbeat and Corrections** (`segmented.tsx`): a 36 px track with
  4 px of inner padding, segments stretched to fill it (wrapping only when labels run long). The selected pill is
  a white fill with dark text in every state — while the switch is off only the row label and the non-selected
  segments dim, so the selected pill no longer grays out; inactive segments stay `aria-disabled` and out of the
  tab order, and ignore clicks.
- **Footer restructured**: the state copy is now its own full-width line, then a control row — the
  "Enable subagents" label (14 px, clickable) left and a standard 36×20 switch (16 px knob) right — then the
  keys line (desktop only). Same order on the phone sheet. Copy shortened: "Off — messages go to Pi only. Turn on
  to spawn with each message." / "On — each message starts a subagent with <model>."
- **The dropdown is capped at 85% of the viewport** (was 70%): only the model list scrolls, the options and
  footer stay pinned, and opening the picker scrolls the selected row into view on desktop too.
- **Favorites rows show the provider again** (muted, before the chip column; provider sections keep omitting it)
  on desktop and phone line 2. The panel is a touch wider (32 rem) so the label fits without truncating model
  names.
- **One left edge**: row text, section headers, empty states and option labels all start at the panel's padding
  edge, aligned with the title and the search text (the selected-row highlight extends into the padding).
- **Corrections hint**: "How many times the subagent may revise its answer after a failed check." (the info icon
  and tooltip stay; German updated to match).
- **Off chip stays muted**: the hover / picker-open wash no longer brightens the text, so an off chip reads muted
  (secondary icon and text, chevron) at rest and while open; geometry unchanged.

[0.11.0]

### Changed

- **The spawn prompt now allows several subagents** (prompt text only — the picker UI is unchanged): one subagent
  remains the default, but when the plan splits into independent parts the coordinator may delegate to several,
  listing each subagent's name, scope and brief in PLAN and keeping the parts independent. Spawn guidance gives
  each subagent a unique name and one brief, keeps writers on disjoint file scopes (never two subagents on the same
  files), and for a batch either awaits `Promise.all` of `spawn({ wait: true, schema })` in one script or spawns all
  and ends the turn. VERIFY, ITERATE, FINISH and HEARTBEAT now work per subagent, by name (`send({ to })`,
  `update({ name })`, `stop({ name, archive: true })`, `answer({ name })` or `list`). The prompt's opening and
  `Task: ` closing, the correction-round wording and the heartbeat-off behaviour are unchanged.

[0.10.0]

### Added

- **Corrections row in the picker**: a segmented control under Heartbeat (1 / 2 / 3 / 4 correction rounds, 2 by
  default) with an info hint, like the Thinking and Heartbeat rows — dimmed and `aria-disabled` while the switch
  is off, active when on (desktop and phone sheet). The prompt's `4. ITERATE — max N correction round(s)` line
  (and its "after N failed rounds" sentence) now follows the pick, singular for 1, and the choice is remembered
  per person and device (records written before the row read as 2).

### Fixed

- **Turning subagents off now strips stale spawn chips from every draft**: drafts are per conversation and
  persist, so a chip armed while on could survive in another composer (start screen, other sessions) and keep
  wrapping messages with the switch off. The button now disarms any spawn chip whenever the switch is off and a
  composer shows, including on mount.
- **The hidden spawn chip lives only while the message has other content**: with subagents on and nothing typed
  the composer is empty again (Send disabled, Stop/Escape work in a running session); typing, pasting or
  attaching inserts the chip at the start, and deleting all content removes it again.

[0.9.0]

### Changed

- **The spawn prompt is now a two-layer coordinator brief** (prompt text only — the picker UI is unchanged): the
  coordinator plans the work (goal, hypothesis, numbered steps, file scope, acceptance criteria AC1..ACn with
  evidence, one deterministic verification command), writes a self-contained brief the subagent alone sees (GOAL /
  CONTEXT / HYPOTHESIS / STEPS / SCOPE / ACCEPTANCE CRITERIA / VERIFY / REPORT), then verifies the answer itself
  (treated as untrusted data, changed files and diff read, verification command re-run, each AC marked
  PASS/FAIL/UNVERIFIED), iterates with at most 2 correction rounds on the same subagent (escalating to a stronger
  model or a fresh spawn if it still fails), and stops the subagent only after verification. Spawn guidance now
  names the subagent, uses a fresh context, sets `wait: true` only when the answer is needed next, passes a schema
  for checkable work, and never polls in a loop. The heartbeat section (wake once, check, do not poll while working)
  appears only when a heartbeat is set. The prompt's opening (`PROMPT_START`) and closing (`Task: `) are unchanged,
  so wrapped messages still split the same way.

# [0.8.2]

### Fixed

- Off-state chip: the hover / picker-open wash now paints the whole chip (trigger + caret slot, one pill) instead of
  the trigger alone leaving the caret outside; the caret slot no longer gets its own hover square. Geometry unchanged
  (the popover still stays put when toggling).

## [0.8.1]

### Fixed

- Toggling subagents on/off no longer shifts the popover: the chip's trigger (the popover's anchor) has the same
  geometry in both states — icon + model name only, with the idle caret moved into a 20x20 trailing slot button like
  the on-state x, and the same gap/padding throughout. Clicking the caret slot opens the picker too.

## Unreleased

### Changed

- Phone model rows now show the provider muted on line 2, before the chips (as the benchmark council's model list
  does): the provider label renders on every row but stays hidden on desktop single-line rows, where rows are
  unchanged. The favorites-only provider exception is gone.

- Segmented controls (Thinking, Heartbeat) get 4 pt inner padding, so a selected end pill never touches the
  container border.

## [0.8.0]

### Changed

- **Picker footer**: line 1 is the state copy on the left ("Off — your messages go to Pi only…" / "On — each message
  starts a subagent with <model>.") with a clickable "Enable subagents" label and the switch on the right; line 2
  is the keys line (↑↓ move · ⏎ pick · Esc close), right-aligned. Phones: copy, then the label + switch row, no keys.
- **Thinking / Heartbeat while off**: inactive — label and segments at 50% opacity, segments `aria-disabled="true"`
  and skipped in the tab order (not clickable) until the switch is on.
- **Selected segment**: solid light pill with dark text (both segmented controls, desktop and phone).
- **Model rows**: fixed-width chip column (holds `current`, the context-window tag and `free`, left-aligned); the
  `current` chip is an outlined accent chip there, never inline by the name; the star is on every row (filled accent
  when favorited, muted outline otherwise — no hover reveal). Provider labels are dropped from the Favorites rows
  (the row tooltip names the provider), so names no longer truncate at the popover's width.

## [0.7.1]

### Changed

- The picker footer keeps only the "Enable subagents" switch (its aria-label still names it): the state explanation
  ("On — each message starts a subagent with …" / "Off — your messages go to Pi only …") and the visible "Enable
  subagents" text label are gone.

## [0.7.0]

### Changed — subagents are sticky while enabled

- **An "Enable subagents" switch in the picker footer** (a `role="switch"`, Space toggles it; on phones the explanation
  sits on one line with the switch row under it, above the safe area). Picking a model turns it on; turning it off
  keeps the picked model, thinking and heartbeat. The switch, model, thinking and heartbeat are remembered per
  person and device, defaulting off for new conversations.
- **Sticky, not one-shot**: while the switch is on, every message starts a subagent with the picked model — Send
  clears the draft and the next message is wrapped again, until the switch goes off. (Before, arming was one-shot:
  Send cleared the spawn chip and the next message was plain.)
- The composer chip always shows the model in play (last picked, else the chat's current model): off is a ghost
  `🤖 <model> ⌄`, on is the accent-tinted `🤖 <model> ×` whose `×` turns the switch off and returns focus to the
  message field.
- Thinking and Heartbeat are dimmed and disabled while off (they only apply while on); the model list stays fully
  interactive in both states.

### Fixed

- Sticky group headers (e.g. ★ FAVORITES) on the phone bottom sheet now cover scrolled rows cleanly: opaque,
  full-width, in the sheet's own colour, with a solid cap above the header.

## [0.6.0]

### Added

- **Phones (< 640 px): the picker is a bottom sheet.** Full width, 16 pt rounded top corners, a 36x5 pt grabber, a
  dimmed backdrop (tap it, the 44 pt x button, or swipe down on the grabber / list top to close, focus back on the
  chip), 220 ms slide-up (none with reduced motion), max height 85dvh sized from the visual viewport while the
  keyboard is up, 16 pt inner padding + bottom safe-area inset. Title row, search, the model list (the only
  scrolling area, with its bottom fade), Thinking and Heartbeat always visible, footer. 44 pt rows (two-line under
  390 px: name, then provider and tags muted, check at the leading edge, star at the trailing edge, 44x44 pt hit
  area), 36 pt search and segmented controls with 3 pt container padding. Desktop/tablet popover unchanged; 640-800
  px gets composer-width rules, 16 pt padding and row text aligned with the title.

### Fixed

- Phone sheet max height: --ss-vv-height is set in px now, so max-block-size: min(85dvh, ...) computes instead of
  falling back to none: the sheet stays within 85dvh and the model list scrolls to the last model with options and
  footer pinned.

## [0.5.2]

### Fixed

- The spawn chip stays the message's first part: words (or chips) placed before it — a caret at the start of the
  field, before the invisible chip — are moved after it, so the chat always shows the subagent prompt before the
  person's own words.

## [0.5.1]

### Removed

- The dropdown footer's armed line ("Subagent ready — Send starts it.") and its Turn off button: the
  chip's × removes the subagent now. The idle line ("Pick a model: your next message starts a subagent with
  it.") and the keys stay.

## [0.5.0]

### Changed — the composer chip, simplified

- The armed trigger is an attachment-style chip: `🤖 Muse Glimmer 1.5 30B ×` — accent robot, model name in the
  normal text colour, ~10% accent background with a 1px ~25% accent border, no "Subagent" word, no chevron, no "·".
  Its name drops the packing suffix (oQ4e, MTP, Preview …; A3B stays) and truncates only when the row is narrow.
- The `×` removes the subagent and returns the caret to the message field; the name opens the picker (tooltip
  "Change subagent model"; aria-label "Subagent: <model> — change model").
- Idle is `🤖 ⌄` alone: a small ghost chip with a muted icon, no text or background.
- The Send button is the plain arrow again; the robot-and-arrow icon while armed is gone.

## [0.4.0]

### Changed — the picker, polished

- Panel capped at 70% of the viewport (or the room there is); only the model list scrolls, with a fade at its bottom
  while more rows are below; the options and footer stay pinned.
- Search: magnifier icon, a clear × while non-empty, an empty state naming the query, one thin accent focus ring.
- Section headers are small tracked capitals; **Favorites** has a star; each row's star (on hover, always on a
  favorite) stars/unstars the model in the model curator's curation in place; the chat's model is tagged `current`;
  packing suffixes (oQ4e, A3B, MTP …) are dimmed; context-window and `free` tags sit at the row's end.
- Thinking and Heartbeat are segmented controls in a fixed label column, aligned; **Off** comes first in both; the
  Thinking row follows the model (hidden when it has no levels beyond Off); Heartbeat has an info tooltip.
- Keyboard: ↑ ↓ move the highlight, ↵ picks (also the first match while searching), Esc closes.
- Hover is a light wash, the selected row keeps its stronger fill and check; the armed trigger reads
  `Subagent · <model>` with an ellipsis when long; while armed the Send button shows a robot with an arrow.
- Clearer words: "Pick a model: your next message starts a subagent with it." / "Subagent ready — Send starts it.";
  thinking levels read Off, Low, Medium, High, Extra high, Max.

## [0.3.0]

### Added

- A **Thinking** row in the dropdown: the levels the chosen model runs at (every level before a model is picked), the
  model's default where none was picked. Picking another level rewrites the armed chip's prompt at once (its
  `thinking` in the spawn call) and is remembered per person and device with the model and heartbeat.
- The dropdown stays open as you click in it: picking a model, a thinking level, the heartbeat or Turn off changes the message and leaves the list open — Escape, a click outside or the trigger closes it.
- The spawn mention shows the prompt it carries **in the chat**: a sent message draws it as the prompt's words before
  the person's own — hidden only in the composer's text box, as before.

## [0.2.0]

### Changed

- The Subagent trigger moved from the row under the composer's field (the `footer` slot) to the composer's controls
  row, beside Send inside the field (`controls` slot).
- Picking a model no longer writes the wrapped prompt into the text box. It puts an invisible mention chip at the
  start of the composer instead: the chip renders nothing, its label carries the prompt, and the composer's Send
  sends it as `@<label>`. The text box only shows the person's own task; the trigger still shows the chosen model's
  name while the chip is armed, and Turn off removes the chip.

## [0.1.0]

### Added

- A button at the end of the composer's footer row, opening a dropdown to pick the model and the heartbeat interval.
- Picking a model wraps the message typed in the composer: the prompt that spawns the subagent on that model (checked
  on at that heartbeat) goes before the person's words, and the composer's own Send sends it.
- The list follows the model curator's curation (hidden models left out, favorites first).
- The model and heartbeat chosen are remembered per person and device; Turn off takes the prompt away again.

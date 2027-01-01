// The council panel's aspect behavior, in a real Chromium on a real Pi (`componentPage`): each judge's aspect
// select lists all 11 aspects and defaults by index; changing the judge count re-applies the default; picking performance
// switches the benchmark hint; arming inserts the council chip, which expands into the protocol. The
// panel is rendered inside a real `Composer.Root` (its `useActions` throws outside one) with fabricated model rows,
// so no provider needs to be signed in. Run with `npm run test:page`.
import assert from "node:assert/strict";
import { it } from "node:test";
import { Composer, type ComposerActions, type ComposerChip } from "@earendil-works/elanor-react";
import type { ModelId, ModelInfo, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { type ComponentPage, componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { Popover, usePopup } from "@earendil-works/pi-roam/v1/web";
import { fireEvent, waitFor } from "@testing-library/dom";
import { CouncilMention } from "../contract.ts";
import { Panel, parseRememberedCouncil, useDropRevertedChip } from "../council.tsx";
import { councilExpander } from "../expand.ts";
import { ASPECT_IDS, aspectById, defaultAspectFor } from "../prompt.ts";

function model(id: string, name: string): ModelInfo {
	return {
		model: id as ModelId,
		name,
		reasoning: true,
		thinkingLevels: ["off", "low", "medium", "high"],
		contextWindow: 131_072,
		cost: { input: 1, output: 2, cacheRead: 0.5, cacheWrite: 1 },
	};
}

const ROWS: readonly ProviderRows[] = [
	{
		provider: "provider-a" as ProviderId,
		name: "Provider A",
		providerName: "Provider A",
		models: [model("a-one", "A One"), model("a-two", "A Two")],
	},
	{
		provider: "provider-b" as ProviderId,
		name: "Provider B",
		providerName: "Provider B",
		models: [model("b-one", "B One"), model("b-two", "B Two")],
	},
];

/** The panel in its own popover (as `CouncilChip` draws it), inside a composer: the panel's `Popover.Title`
 * needs a `Popover.Root` ancestor, so the harness draws one with a trigger the case opens. */
function PanelHarness({ holder }: { readonly holder: { current: ComposerActions | null } }) {
	const popup = usePopup();
	return (
		<Composer.Root
			actionsRef={holder}
			toText={(value) => value.filter((segment) => typeof segment === "string").join("")}
		>
			<Popover.Root modal="trap-focus" popup={popup}>
				<Popover.Trigger data-testid="open-panel" render={<button type="button">Open panel</button>} />
				<Popover.Portal>
					<Popover.Positioner side="top" sideOffset={8}>
						<Popover.Popup aria-label="Council" className="bc-panel" data-benchmark-council-panel="">
							<Panel
								armed={false}
								chatModel={null}
								focus={() => {}}
								isPhone={false}
								onClose={() => {}}
								rows={ROWS}
							/>
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
		</Composer.Root>
	);
}

/** Renders the panel harness and opens it, returning the holder `Composer.Root` fills with its actions. */
async function renderPanel(page: ComponentPage): Promise<{ current: ComposerActions | null }> {
	const holder: { current: ComposerActions | null } = { current: null };
	page.render(<PanelHarness holder={holder} />);
	await page.loaded();
	const trigger = document.querySelector<HTMLElement>('[data-testid="open-panel"]');
	assert.ok(trigger !== null, "the panel trigger");
	await page.user.click(trigger);
	await waitFor(() => assert.equal(document.querySelectorAll("[data-bc-aspect]").length, 3, "the panel opened"));
	return holder;
}

function aspectSelect(at: number): HTMLSelectElement {
	const select = document.querySelector<HTMLSelectElement>(`[data-bc-aspect="${at}"]`);
	assert.ok(select !== null, `judge ${at}'s aspect select`);
	return select;
}

function segment(dataAttr: string, value: number): HTMLElement {
	const el = document.querySelector<HTMLElement>(`[${dataAttr}="${value}"]`);
	assert.ok(el !== null, `${dataAttr}=${value}`);
	return el;
}

it("lists all 11 aspects per judge, defaulting by index", async () => {
	const page = await componentPage();
	await renderPanel(page);
	// Three judges by default: the priority list by index, never performance.
	assert.equal(document.querySelectorAll("[data-bc-aspect]").length, 3);
	for (let at = 1; at <= 3; at += 1) {
		const select = aspectSelect(at);
		assert.deepEqual(
			[...select.options].map((option) => option.value),
			[...ASPECT_IDS],
			`judge ${at} lists every aspect`,
		);
		assert.equal(select.value, defaultAspectFor(at - 1, 3), `judge ${at} defaults by index`);
	}
});

it("re-applies the default by index when the judge count changes", async () => {
	const page = await componentPage();
	await renderPanel(page);
	await page.user.click(segment("data-bc-count", 1));
	await waitFor(() => assert.equal(document.querySelectorAll("[data-bc-aspect]").length, 1));
	assert.equal(aspectSelect(1).value, "general");
	await page.user.click(segment("data-bc-count", 2));
	await waitFor(() => assert.equal(document.querySelectorAll("[data-bc-aspect]").length, 2));
	assert.equal(aspectSelect(1).value, "correctness");
	assert.equal(aspectSelect(2).value, "security");
});

it("switches the benchmark hint when a judge takes speed", async () => {
	const page = await componentPage();
	await renderPanel(page);
	const hint = (): string => document.querySelector(".bc-hint")?.textContent ?? "";
	assert.match(hint(), /No measured judge/);
	fireEvent.change(aspectSelect(1), { target: { value: "speed" } });
	await waitFor(() => assert.match(hint(), /Leave empty to have the worker build a benchmark/));
});

it("arms with a council chip, not text, and the chip expands into the protocol", async () => {
	const page = await componentPage();
	const holder = await renderPanel(page);
	// Judge 1 takes speed (held as pending until a model is picked), then a model; judges 2 and 3 get models.
	fireEvent.change(aspectSelect(1), { target: { value: "speed" } });
	await pickModel(page, 1, "A One");
	await pickModel(page, 2, "A Two");
	await pickModel(page, 3, "B One");
	// The row's accessible name carries the aspect, not just the model.
	await waitFor(() => {
		const row = document.querySelector<HTMLElement>('[data-bc-judge="1"]');
		assert.ok(row !== null);
		assert.match(row.getAttribute("aria-label") ?? "", /Performance/);
	});
	const switchEl = document.querySelector<HTMLElement>("[data-bc-switch]");
	assert.ok(switchEl !== null, "the arm switch");
	await page.user.click(switchEl);
	let chip: { readonly label: string; readonly subject?: unknown } | undefined;
	await waitFor(() => {
		const value = holder.current?.getValue() ?? [];
		assert.equal(
			value
				.filter((segment) => typeof segment === "string")
				.join("")
				.trim(),
			"",
			"no prompt text",
		);
		const found = value.find((segment) => typeof segment !== "string");
		assert.ok(found !== undefined, "arming inserted the council chip");
		chip = found;
	});
	assert.equal(chip?.label, "Council: 3 judges, 8 rounds, 9.5");
	const expanded = await councilExpander.expand(chip?.subject as never, {} as never, {} as never, {} as never);
	assert.ok(expanded.kind === "expanded" && expanded.content[0]?.type === "text");
	assert.match(expanded.content[0].text, /- Performance \[judge 1\]: /);
});

it("shows the arrow/Enter keyboard hint in the nested model list, not the panel footer", async () => {
	const page = await componentPage();
	await renderPanel(page);
	// The panel footer carries only Esc close; ↑↓/⏎ work only in the model list's search.
	assert.equal(document.querySelector(".bc-panel .bc-keys")?.textContent, "Esc close");
	const row = document.querySelector<HTMLElement>('[data-bc-judge="1"]');
	assert.ok(row !== null, "judge 1's row");
	await page.user.click(row);
	await waitFor(() => {
		const panel = document.querySelector<HTMLElement>('[data-bc-model-panel="1"]');
		assert.ok(panel !== null, "the nested model list");
		assert.equal(panel.querySelector(".bc-keys")?.textContent, "↑↓ move · ⏎ pick · Esc close");
	});
});

it("exposes the model list as a plain list of buttons whose keyboard row tracks the arrow keys", async () => {
	const page = await componentPage();
	await renderPanel(page);
	const row = document.querySelector<HTMLElement>('[data-bc-judge="1"]');
	assert.ok(row !== null, "judge 1's row");
	await page.user.click(row);
	let search: HTMLInputElement | null = null;
	await waitFor(() => {
		const panel = document.querySelector<HTMLElement>('[data-bc-model-panel="1"]');
		assert.ok(panel !== null, "the nested model list");
		search = panel.querySelector<HTMLInputElement>("[data-bc-search]");
		assert.ok(search !== null, "the model search");
		// No listbox/combobox roles: the star buttons beside each row would be invalid listbox children.
		assert.equal(search.getAttribute("role"), null, "the search is a plain input, not a combobox");
		assert.equal(search.getAttribute("aria-label"), "Search models");
		assert.equal(panel.querySelector("[data-bc-list]")?.tagName, "UL");
		assert.equal(panel.querySelectorAll(".bc-model").length, 4, "one button per offered model");
		assert.equal(panel.querySelectorAll("li.bc-row").length, 4, "one list item per offered model");
	});
	assert.ok(search !== null);
	await page.user.click(search);
	await page.user.keyboard("{ArrowDown}");
	await waitFor(() => {
		const active = document.querySelector<HTMLElement>('.bc-model[data-active="true"]');
		assert.ok(active !== null, "arrowing down marks the first row active");
		assert.equal(active.textContent?.includes("A One"), true);
		// Real focus moves to the active row's button, so assistive technology announces it — not just
		// a data-active attribute on a row focus never reaches.
		assert.equal(document.activeElement, active, "arrowing down focuses the first row's button");
	});
	// Arrowing again from the focused row keeps moving (the button handles ↑↓ itself) and keeps focus.
	await page.user.keyboard("{ArrowDown}");
	await waitFor(() => {
		const active = document.querySelector<HTMLElement>('.bc-model[data-active="true"]');
		assert.ok(active !== null);
		assert.equal(active.textContent?.includes("A Two"), true);
		assert.equal(document.activeElement, active, "arrowing down from a row focuses the next row");
	});
	await page.user.keyboard("{ArrowUp}");
	await waitFor(() => {
		const active = document.querySelector<HTMLElement>('.bc-model[data-active="true"]');
		assert.ok(active !== null);
		assert.equal(active.textContent?.includes("A One"), true);
		assert.equal(document.activeElement, active, "arrowing up focuses the previous row");
	});
});

it("exposes exactly one Arm council control: the switch, with a non-focusable label beside it", async () => {
	const page = await componentPage();
	await renderPanel(page);
	const labels = document.querySelectorAll("[data-bc-switch-label]");
	assert.equal(labels.length, 1);
	assert.equal(labels[0]?.tagName, "SPAN");
	assert.equal(labels[0]?.getAttribute("aria-hidden"), "true");
	const switches = document.querySelectorAll('[role="switch"]');
	assert.equal(switches.length, 1);
	assert.equal(switches[0]?.getAttribute("aria-label"), "Arm council");
	assert.equal(
		[...document.querySelectorAll("button")].filter((el) => el.getAttribute("aria-label") === "Arm council").length,
		1,
	);
});

async function pickModel(page: ComponentPage, at: number, name: string): Promise<void> {
	const row = document.querySelector<HTMLElement>(`[data-bc-judge="${at}"]`);
	assert.ok(row !== null, `judge ${at}'s row`);
	await page.user.click(row);
	// The model rows are plain buttons (no option role), so pick by the row's name text, not by role.
	const nameEl = await page.screen.findByText(name, { exact: true });
	const option = nameEl.closest<HTMLElement>(".bc-model");
	assert.ok(option !== null, `the ${name} model button`);
	await page.user.click(option);
	await waitFor(() =>
		assert.ok(
			document.querySelector(`[data-bc-judge="${at}"]`)?.getAttribute("aria-label")?.includes("change model"),
		),
	);
}

// Backspace on a council chip: Pi's composer sets `chipDeletion: "revert"` for mention chips, so Backspace next
// to a chip replaces it with `@<label>` text. The hook drops that text again, so Backspace takes the chip whole.
// The harness mirrors Pi's settings: revert on Backspace, `toText` writing a chip as `@<label>`.
type CouncilChipValue = ComposerChip & {
	readonly kind: "mention";
	readonly type: string;
	readonly subject: unknown;
};

const COUNCIL_CHIP: CouncilChipValue = {
	kind: "mention",
	id: "council-chip",
	type: CouncilMention.name,
	subject: {
		judges: [
			{ provider: "p", providerName: "P", model: "m", modelName: "M", thinking: "medium", aspect: "general" },
			{ provider: "p", providerName: "P", model: "m", modelName: "M", thinking: "medium", aspect: "general" },
			{ provider: "p", providerName: "P", model: "m", modelName: "M", thinking: "medium", aspect: "general" },
		],
		rounds: 8,
		passScore: 9.5,
		benchmarkCommand: "",
	},
	label: "Council: 3 judges, 8 rounds, 9.5",
};

/** Calls the hook under test inside a composer, as `CouncilChip` does. */
function DropRevertedChipProbe() {
	useDropRevertedChip();
	return null;
}

function RevertHarness({ holder }: { readonly holder: { current: ComposerActions | null } }) {
	return (
		<Composer.Root
			actionsRef={holder}
			chipDeletion={() => "revert"}
			toText={(value) =>
				value.map((segment) => (typeof segment === "string" ? segment : `@${segment.label}`)).join("")
			}
		>
			<Composer.InputGroup>
				<Composer.Prompt aria-label="Message" />
			</Composer.InputGroup>
			<DropRevertedChipProbe />
		</Composer.Root>
	);
}

async function renderRevert(page: ComponentPage): Promise<{ current: ComposerActions | null }> {
	const holder: { current: ComposerActions | null } = { current: null };
	page.render(<RevertHarness holder={holder} />);
	await page.loaded();
	assert.ok(holder.current !== null, "the composer actions");
	return holder;
}

/** Presses Backspace until the chip is gone (the space arming put after it goes first), at most `maxPresses`. */
async function backspaceUntilChipGone(
	page: ComponentPage,
	holder: { current: ComposerActions | null },
	maxPresses: number,
): Promise<void> {
	for (let press = 0; press < maxPresses; press += 1) {
		await page.user.keyboard("{Backspace}");
		const value = holder.current?.getValue() ?? [];
		if (!value.some((segment) => typeof segment !== "string")) return;
	}
	assert.fail("the chip never reverted");
}

function textOf(holder: { current: ComposerActions | null }): string {
	return (holder.current?.getValue() ?? []).filter((segment) => typeof segment === "string").join("");
}

function chipCount(holder: { current: ComposerActions | null }): number {
	return (holder.current?.getValue() ?? []).filter((segment) => typeof segment !== "string").length;
}

it("Backspace on the council chip takes it whole, leaving no @Council text", async () => {
	const page = await componentPage();
	const holder = await renderRevert(page);
	holder.current?.insert([COUNCIL_CHIP, " "]);
	holder.current?.focus({ at: "end" });
	await backspaceUntilChipGone(page, holder, 3);
	await waitFor(() => {
		assert.equal(chipCount(holder), 0, "no chip remains");
		assert.equal(textOf(holder), "", "no @Council text remains");
		assert.equal(holder.current?.getValue().length, 0, "the value is empty");
	});
});

it("Backspace on the council chip keeps the words after it", async () => {
	const page = await componentPage();
	const holder = await renderRevert(page);
	holder.current?.insert([COUNCIL_CHIP, " ", "Make the footer readable."]);
	holder.current?.focus({ at: "start" });
	// Two arrows: the first selects the chip, the second moves the caret past it unselected, so Backspace reverts.
	await page.user.keyboard("{ArrowRight}{ArrowRight}");
	await backspaceUntilChipGone(page, holder, 2);
	await waitFor(() => {
		assert.equal(chipCount(holder), 0, "no chip remains");
		assert.equal(textOf(holder), "Make the footer readable.", "the words after the chip are kept");
	});
});

it("Backspace on the council chip leaves the caret where the chip was", async () => {
	const page = await componentPage();
	const holder = await renderRevert(page);
	holder.current?.insert([COUNCIL_CHIP, " ", "Make the footer readable."]);
	holder.current?.focus({ at: "start" });
	// Two arrows: the first selects the chip, the second moves the caret past it unselected, so Backspace reverts.
	await page.user.keyboard("{ArrowRight}{ArrowRight}");
	await backspaceUntilChipGone(page, holder, 2);
	// The caret stays where the chip was: typing lands before the kept words, not at the end of the message.
	await page.user.keyboard("X");
	await waitFor(() => {
		assert.equal(chipCount(holder), 0, "no chip remains");
		assert.equal(textOf(holder), "XMake the footer readable.", "the typed character lands where the chip was");
	});
});

it("keeps a stored record with an out-of-catalog aspect id, falling back by index instead of resetting", () => {
	// A renamed or removed aspect id parses as an unknown string; the other remembered settings survive,
	// and the runtime fallback resolves the stale aspect to the default by index.
	const parsed = parseRememberedCouncil({
		count: 3,
		judges: [
			{
				provider: "provider-a",
				providerName: "Provider A",
				model: "a-one",
				modelName: "A One",
				thinking: "medium",
				aspect: "retired-aspect",
			},
			null,
			null,
		],
		rounds: 5,
		passScore: 8,
		benchmarkCommand: "npm run benchmark",
	});
	assert.ok(parsed !== undefined, "the record parses instead of resetting");
	assert.equal(parsed.count, 3);
	assert.equal(parsed.rounds, 5);
	assert.equal(parsed.passScore, 8);
	assert.equal(parsed.benchmarkCommand, "npm run benchmark");
	assert.equal(parsed.judges[0]?.aspect, "retired-aspect");
	// The fallback the panel applies: unknown id -> default by index (correctness for judge 1 of 3).
	assert.equal(aspectById(parsed.judges[0]?.aspect)?.id ?? defaultAspectFor(0, 3), "correctness");
	// A record with a genuinely malformed field is still refused.
	assert.equal(
		parseRememberedCouncil({ count: "three", judges: [], rounds: 5, passScore: 8, benchmarkCommand: "" }),
		undefined,
	);
});

// Tests for the panel's texts in ../messages.ts: the aspect labels in both languages come from the catalog in
// aspects.ts (English derived, German hand-written but typed `Record<AspectId, string>`), so a new or renamed aspect
// can never silently show its raw id in the panel. The catalogs are read as the page renders them — through
// `messages.translations`, the `Translations` entries a facet contributes — not through a host language.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { MessageValue } from "@earendil-works/chord";
import { ASPECT_IDS, ASPECTS } from "../aspects.ts";
import { messages } from "../messages.ts";

/** A catalog entry as people read it: its function called with its arguments, else its text. */
function call(value: MessageValue | undefined, ...args: readonly unknown[]): string {
	if (typeof value === "function") return value(...(args as never[]));
	assert.ok(typeof value === "string", "expected a message");
	return value;
}

const catalogs = new Map(messages.translations.map((entry) => [entry.locale, entry.messages]));
const en = catalogs.get("en");
const de = catalogs.get("de");

it("labels every aspect in English from the catalog, and in German without falling back to the raw id", () => {
	assert.ok(en !== undefined && de !== undefined, "both languages are contributed");
	for (const id of ASPECT_IDS) {
		const catalog = ASPECTS.find((aspect) => aspect.id === id);
		assert.ok(catalog !== undefined, id);
		// English is the catalog's own label, derived not hand-copied.
		assert.equal(call(en.aspect, id), catalog.label, id);
		// German is a real translation, never the raw id (the old `?? id` fallback).
		assert.notEqual(call(de.aspect, id), id, id);
		assert.ok(call(de.aspect, id).length > 0, id);
	}
});

it("keeps the arrow/Enter hint where those keys work: the model list, not the panel footer", () => {
	// The panel itself has no ↑↓/⏎ handling (only the nested model list's search input does), so the panel
	// footer says only Esc close; the move/pick hint lives in the model list.
	assert.equal(call(en?.keys), "Esc close");
	assert.equal(call(de?.keys), "Esc schließen");
	assert.equal(call(en?.listKeys), "↑↓ move · ⏎ pick · Esc close");
	assert.equal(call(de?.listKeys), "↑↓ bewegen · ⏎ wählen · Esc schließen");
});

it("names the judge row's accessible label with the aspect, in both languages", () => {
	assert.equal(
		call(en?.judgePickedLabel, 2, "Qwen4 35B A3B", "speed"),
		"Judge 2: Qwen4 35B A3B, Performance, change model",
	);
	assert.equal(
		call(de?.judgePickedLabel, 2, "Qwen4 35B A3B", "speed"),
		"Richter 2: Qwen4 35B A3B, Leistung, Modell wechseln",
	);
});

it("generalizes the no-measured hint, in both languages", () => {
	assert.ok(call(en?.benchmarkHintNoMeasured).includes("No measured judge"));
	assert.ok(call(en?.benchmarkHintNoMeasured).includes("no verdict may use them"));
	assert.ok(!call(en?.benchmarkHintNoMeasured).includes("speed judge"));
	assert.ok(call(de?.benchmarkHintNoMeasured).includes("gemessener Richter"));
});

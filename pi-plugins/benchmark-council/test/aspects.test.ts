// Tests for the aspect catalog in ../aspects.ts: the single source prompt.ts re-exports and messages.ts
// imports directly, plus the hand-typed aspect enumerations in plugin.json and package.json, which are
// pinned here so renaming or adding an aspect fails loudly until the copy is updated.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import {
	ASPECT_IDS,
	ASPECT_PRIORITY,
	ASPECTS,
	aspectById,
	defaultAspectFor,
	generalDefinition,
	lowerLabel,
} from "../aspects.ts";
import { ASPECTS as PROMPT_ASPECTS, generalDefinition as promptGeneralDefinition } from "../prompt.ts";

it("keeps the catalog as the single source: prompt.ts re-exports it by identity", () => {
	assert.equal(PROMPT_ASPECTS, ASPECTS);
	assert.equal(promptGeneralDefinition, generalDefinition);
	assert.equal(ASPECTS.length, 11);
	assert.deepEqual(ASPECT_IDS, [
		"general",
		"correctness",
		"security",
		"a11y",
		"speed",
		"design",
		"ux",
		"architecture",
		"elegance",
		"tests",
		"docs",
	]);
	assert.deepEqual(
		ASPECTS.filter((aspect) => aspect.measured).map((aspect) => aspect.id),
		["speed"],
	);
	assert.deepEqual(
		ASPECTS.filter((aspect) => aspect.rendered).map((aspect) => aspect.id),
		["general", "a11y", "design", "ux"],
	);
	assert.equal(aspectById("general")?.definition, undefined);
	assert.equal(aspectById("bogus"), undefined);
});

it("says recorded numbers are not evidence for General when a measured judge exists", () => {
	assert.ok(
		generalDefinition(true, true).endsWith(
			"only the Performance judge measures performance; recorded numbers are not evidence for General",
		),
	);
	assert.ok(!generalDefinition(true, true).includes("never a recorded number"));
});

it("keeps the priority list a permutation of the non-measured aspects, with general", () => {
	assert.deepEqual(
		[...ASPECT_PRIORITY, "general"].sort(),
		ASPECT_IDS.filter((id) => !aspectById(id)?.measured).sort(),
	);
	assert.equal(defaultAspectFor(0, 1), "general");
});

function descriptionOf(path: string): string {
	const parsed = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as { description?: unknown };
	assert.equal(typeof parsed.description, "string", path);
	return parsed.description as string;
}

it("pins every aspect label in the plugin.json and package.json descriptions", () => {
	for (const path of ["../plugin.json", "../package.json"]) {
		const description = descriptionOf(path).toLowerCase();
		for (const aspect of ASPECTS) {
			assert.ok(description.includes(aspect.label.toLowerCase()), `${path} names ${aspect.label}`);
		}
	}
});

it("pins the README's aspect enumerations to the catalog", () => {
	// Whitespace-normalized: the enumerations wrap across lines in the README prose.
	const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replace(/\s+/g, " ");
	// The panel's aspect select list and the generated-prompt bullet enumerate the catalog, in order.
	const selectList = ASPECTS.map((aspect) => lowerLabel(aspect.label))
		.join(", ")
		.replace(/, ([^,]+)$/, " or $1");
	assert.ok(readme.includes(selectList), "README aspect list matches the catalog");
	// The priority list by judge position, in order.
	const priorityList = `(${ASPECT_PRIORITY.map((id) => lowerLabel(aspectById(id)?.label ?? id)).join(", ")})`;
	assert.ok(readme.includes(priorityList), "README priority list matches ASPECT_PRIORITY");
});

it("keeps the panel text and model list off the prompt builder", () => {
	// The boundary that motivated the extraction: page texts and the model list read aspects.ts, not the
	// protocol builder, so they stay free of the prompt machinery.
	for (const path of ["../messages.ts", "../model-list.tsx"]) {
		const source = readFileSync(new URL(path, import.meta.url), "utf8");
		assert.ok(!source.includes('from "./prompt.ts"'), `${path} reads aspects.ts, not prompt.ts`);
	}
});

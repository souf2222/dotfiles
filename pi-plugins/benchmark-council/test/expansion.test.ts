// End-to-end: a sent council chip reaches the model as the protocol inside a `<mention>` block. The chip is
// submitted through a real session's harness (its `Expansion` expanding the mention, as the sessions plugin's send
// does), and the faux model records the request it received. Run with `npm test`.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, uuidv7 } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	builtInPlugin,
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import type { Message } from "@earendil-works/pi-roam/v1/worker";
import { fauxAssistantMessage, fauxText, ROOT_CONVERSATION_ID } from "@earendil-works/pi-roam/v1/worker";
import { Expansion } from "@earendil-works/pi-roam/v1/worker/mentions";
import { CouncilMention } from "../contract.ts";

const SOURCE = fileURLToPath(new URL("../", import.meta.url)).replace(/\/$/, "");

/**
 * A bare copy of the plugin (no `node_modules`): the worker-facet build refuses API files resolved under the plugin's
 * own `node_modules` (its root claims them, then rejects them), so the plugin under test is built from a bare copy,
 * the API package resolving from the app's install outside it.
 */
async function bareCopy(): Promise<string> {
	const parent = await mkdtemp(join(tmpdir(), "benchmark-council-"));
	const dir = join(parent, "plugin");
	await mkdir(dir);
	await cp(SOURCE, dir, {
		recursive: true,
		filter: (src) => {
			const top = relative(SOURCE, src).split(sep)[0];
			return top !== "node_modules" && top !== ".git" && top !== "screenshots" && top !== "test";
		},
	});
	return dir;
}

/** The text of a message's content parts (a string, or its `TextContent` parts joined). */
function textOf(message: Message): string {
	if (message.role !== "user") return "";
	return typeof message.content === "string"
		? message.content
		: message.content
				.filter((part) => part.type === "text")
				.map((part) => part.text)
				.join("\n");
}

it("a sent council chip reaches the model as the protocol inside a <mention> block", async () => {
	const pluginDir = await bareCopy();
	let t: TestServer | undefined;
	let h: TestHarness | undefined;
	try {
		// The mentions plugin is already loaded by the server; adding it again fails, so only the harness loads it.
		t = await testServer({ plugins: [pluginDir, TEST_MODEL_PROVIDER] }, context);
		const active = await testHarness(t, { plugins: [pluginDir, builtInPlugin("mentions")] }, context);
		h = active;
		let seen: readonly Message[] = [];
		active.respond([
			(request) => {
				seen = request.messages;
				return fauxAssistantMessage([fauxText("ok")]);
			},
		]);
		const subject = {
			judges: [
				{
					provider: "p",
					providerName: "P",
					model: "m",
					modelName: "M",
					thinking: "medium",
					aspect: "general",
				},
			],
			rounds: 2,
			passScore: 9,
			benchmarkCommand: "",
		};
		const label = "Council: 1 judge, 2 rounds, 9";
		const text = `@${label} Make the footer readable.`;
		const me = await owner(t, context);
		const harness = await active.harness(context);
		const conversation = conversationKey(ROOT_CONVERSATION_ID);
		const expansion = await active.host.get(Expansion, {}, context);
		const mentions = [
			{
				type: CouncilMention.name,
				subject,
				label,
				at: 0,
				end: label.length + 1,
			},
		];
		const id = await harness.submit(
			undefined,
			{
				text,
				requestId: uuidv7(),
				author: { kind: "person", person: me.person, name: me.name },
				mentions: (deadline, ctx) => expansion.expand({ conversation, text, mentions, deadline }, ctx),
			},
			context,
		);
		const handle = await harness.durable.submission(id, context);
		assert.ok(handle !== undefined, "the submission handle");
		const record = await handle.wait(context);
		assert.equal(record.status, "done", "the submission settles done");
		assert.deepEqual(active.errors, [], "the worker reports no errors");
		const lastUser = [...seen].reverse().find((message) => message.role === "user");
		assert.ok(lastUser !== undefined, "the model got a user message");
		const said = textOf(lastUser);
		assert.match(said, /<mention/, "the chip arrives as a <mention> block");
		assert.match(said, /soufiane__benchmark_council__council/, "the block names the council type");
		assert.match(said, /Run a council on the goal in this message\./, "the block holds the protocol");
		assert.match(said, /Make the footer readable\./, "the block keeps the goal words");
	} finally {
		await h?.close(context);
		await t?.close(context);
		await rm(dirname(pluginDir), { recursive: true, force: true });
	}
});

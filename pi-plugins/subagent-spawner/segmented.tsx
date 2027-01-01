// One shared segmented control for the picker's pinned rows: Thinking, Heartbeat and Corrections (spawner.tsx).
// A fixed label column (with an optional info hint) beside a track of single-select segments; the selected
// segment is a white pill with dark text in every state. While the switch is off the segments are
// `aria-disabled`, out of the tab order and ignore clicks — only the label and the non-selected segments dim,
// so the selected pill stays at full contrast (see .ss-options in spawner.css).

import { InfoIcon } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

/** One segment of a `Segmented` control: its value, and the text it shows. */
export type SegmentOption<V extends string | number> = {
	readonly value: V;
	readonly label: ReactNode;
};

/** A labelled segmented control: the row's label (with an optional info hint) and its track of segments. */
export function Segmented<V extends string | number>(props: {
	/** The row's name: the visible label and the group's accessible name. */
	readonly label: string;
	/** The info hint beside the label, if the row explains itself (`undefined`: no info icon). */
	readonly hint?: string;
	readonly options: readonly SegmentOption<V>[];
	/** The value the selected pill shows. */
	readonly value: V;
	/** A segment picked (ignored while `enabled` is false). */
	readonly onSelect: (value: V) => void;
	/** Whether the pick applies now (the picker's switch). */
	readonly enabled: boolean;
	/** The data attribute each segment carries, so the code and tests can find them (`data-ss-thinking` …). */
	readonly dataAttr: "data-ss-thinking" | "data-ss-heartbeat" | "data-ss-rounds";
}): ReactNode {
	const { label, hint, options, value, onSelect, enabled, dataAttr } = props;
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset would need its legend; the label beside the choices names them.
		<div aria-label={label} className="ss-option" role="group">
			<span className="ss-label">
				{label}
				{hint === undefined ? null : (
					<span aria-label={hint} className="ss-info" role="img" title={hint}>
						<InfoIcon aria-hidden="true" />
					</span>
				)}
			</span>
			<div className="ss-seg">
				{options.map((option) => (
					<button
						aria-disabled={enabled ? undefined : "true"}
						aria-pressed={value === option.value}
						className="ss-segb"
						key={String(option.value)}
						onClick={() => {
							if (enabled) onSelect(option.value);
						}}
						tabIndex={enabled ? undefined : -1}
						type="button"
						{...{ [dataAttr]: option.value }}
					>
						{option.label}
					</button>
				))}
			</div>
		</div>
	);
}

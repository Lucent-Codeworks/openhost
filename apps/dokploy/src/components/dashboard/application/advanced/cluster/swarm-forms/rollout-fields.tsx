import ColumnLayout from "@cloudscape-design/components/column-layout";
import type { Control } from "react-hook-form";
import Input from "@cloudscape-design/components/input";
import {
	type Option,
	RhfCustom,
	RhfInput,
	RhfSelect,
} from "~/components/kit/rhf";

export const EMPTY_ROLLOUT = {
	Parallelism: undefined,
	Delay: undefined,
	FailureAction: undefined,
	Monitor: undefined,
	MaxFailureRatio: undefined,
	Order: undefined,
};

const ORDERS = [
	{ value: "stop-first", label: "Stop first" },
	{ value: "start-first", label: "Start first" },
];

/** The fields shared by the swarm update and rollback configs. */
export const RolloutFields = ({
	control,
	noun,
	failureActions,
}: {
	control: Control<any>;
	/** "update" or "rollback", used in the field descriptions. */
	noun: string;
	failureActions: Option[];
}) => (
	<ColumnLayout columns={2}>
		<RhfInput
			control={control}
			name="Parallelism"
			label="Parallelism"
			description={`Number of tasks to ${noun} at the same time.`}
			type="number"
			placeholder="1"
		/>
		<RhfInput
			control={control}
			name="Delay"
			label="Delay (nanoseconds)"
			description={`Delay between task ${noun}s.`}
			type="number"
			placeholder="10000000000"
		/>
		<RhfSelect
			control={control}
			name="FailureAction"
			label="Failure action"
			description={`What to do when the ${noun} fails.`}
			options={failureActions}
			placeholder="Choose a failure action"
		/>
		<RhfInput
			control={control}
			name="Monitor"
			label="Monitor (nanoseconds)"
			description={`How long to watch for failures after each ${noun}.`}
			type="number"
			placeholder="10000000000"
		/>
		<RhfCustom
			control={control}
			name="MaxFailureRatio"
			label="Max failure ratio"
			description="Failure ratio tolerated, from 0 to 1."
			render={({ value, onChange, onBlur, invalid }) => (
				<Input
					type="number"
					step={0.01}
					value={value == null ? "" : String(value)}
					onChange={({ detail }) =>
						// Kept as text so "0." survives typing; the schema coerces it.
						onChange(detail.value === "" ? undefined : detail.value)
					}
					onBlur={onBlur}
					placeholder="0.1"
					invalid={invalid}
				/>
			)}
		/>
		<RhfSelect
			control={control}
			name="Order"
			label="Order"
			description="Whether old tasks stop before new ones start."
			options={ORDERS}
			placeholder="Choose an order"
		/>
	</ColumnLayout>
);

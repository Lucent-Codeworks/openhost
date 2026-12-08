import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import TokenGroup from "@cloudscape-design/components/token-group";
import { useState } from "react";

/** Paths whose changes trigger a deployment, edited as a list of tokens. */
export const WatchPathsField = ({
	value,
	onChange,
	errorText,
}: {
	value: string[] | undefined;
	onChange: (paths: string[]) => void;
	errorText?: string;
}) => {
	const [draft, setDraft] = useState("");
	const paths = value ?? [];

	const add = () => {
		const path = draft.trim();
		if (!path) return;
		onChange([...paths, path]);
		setDraft("");
	};

	return (
		<FormField
			label={
				<span>
					Watch paths <i>- optional</i>
				</span>
			}
			description="A new deployment starts when files in these paths change."
			errorText={errorText}
			stretch
		>
			<SpaceBetween size="xs">
				<div className="flex gap-2">
					<div className="min-w-0 flex-1">
						<Input
							value={draft}
							onChange={({ detail }) => setDraft(detail.value)}
							onKeyDown={(event) => {
								if (event.detail.key !== "Enter") return;
								// Enter would otherwise submit the surrounding form.
								event.preventDefault();
								add();
							}}
							placeholder="src/**, dist/*.js"
						/>
					</div>
					<Button formAction="none" onClick={add} disabled={!draft.trim()}>
						Add
					</Button>
				</div>
				{paths.length > 0 ? (
					<TokenGroup
						items={paths.map((path) => ({ label: path }))}
						onDismiss={({ detail }) =>
							onChange(paths.filter((_, i) => i !== detail.itemIndex))
						}
					/>
				) : (
					<Box variant="small" color="text-body-secondary">
						No watch paths. Every push deploys.
					</Box>
				)}
			</SpaceBetween>
		</FormField>
	);
};

import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import TokenGroup from "@cloudscape-design/components/token-group";
import { type ReactNode, useState } from "react";

/** A list of strings edited as tokens: type, press Enter or Add, dismiss to remove. */
export const TokenListField = ({
	value,
	onChange,
	errorText,
	label,
	description,
	placeholder,
	emptyText,
}: {
	value: string[] | undefined;
	onChange: (values: string[]) => void;
	errorText?: string;
	label: ReactNode;
	description?: ReactNode;
	placeholder?: string;
	emptyText: string;
}) => {
	const [draft, setDraft] = useState("");
	const items = value ?? [];

	const add = () => {
		const next = draft.trim();
		if (!next) return;
		onChange([...items, next]);
		setDraft("");
	};

	return (
		<FormField
			label={label}
			description={description}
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
							placeholder={placeholder}
						/>
					</div>
					<Button formAction="none" onClick={add} disabled={!draft.trim()}>
						Add
					</Button>
				</div>
				{items.length > 0 ? (
					<TokenGroup
						items={items.map((item) => ({ label: item }))}
						onDismiss={({ detail }) =>
							onChange(items.filter((_, i) => i !== detail.itemIndex))
						}
					/>
				) : (
					<Box variant="small" color="text-body-secondary">
						{emptyText}
					</Box>
				)}
			</SpaceBetween>
		</FormField>
	);
};

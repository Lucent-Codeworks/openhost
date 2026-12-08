import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";

const SEARCHABLE_FROM = 10;

interface Props {
	items: { id: string; label: string }[];
	title: string;
	noun: { one: string; other: string };
	triggerLabel?: string;
}

export const ViewAllDialog = ({ items, title, noun, triggerLabel }: Props) => {
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");

	if (items.length === 0) {
		return null;
	}

	const query = search.trim().toLowerCase();
	const filtered = query
		? items.filter((item) => item.label.toLowerCase().includes(query))
		: items;

	const close = () => {
		setOpen(false);
		setSearch("");
	};

	return (
		<>
			<Button variant="inline-link" onClick={() => setOpen(true)}>
				{triggerLabel ?? `View all ${noun.other}`}
			</Button>
			<Modal
				visible={open}
				onDismiss={close}
				size="small"
				header={
					<Header
						description={
							items.length === 1
								? `1 ${noun.one}`
								: `${items.length} ${noun.other}`
						}
					>
						{title}
					</Header>
				}
			>
				<SpaceBetween size="s">
					{items.length > SEARCHABLE_FROM && (
						<TextFilter
							filteringText={search}
							onChange={({ detail }) => setSearch(detail.filteringText)}
							filteringPlaceholder={`Search ${noun.other}`}
						/>
					)}
					<div className="max-h-72 overflow-y-auto">
						{filtered.map((item) => (
							<Box key={item.id} padding={{ vertical: "xxs" }}>
								{item.label}
							</Box>
						))}
						{filtered.length === 0 && (
							<Box color="text-status-inactive">
								No {noun.other} match "{search.trim()}"
							</Box>
						)}
					</div>
				</SpaceBetween>
			</Modal>
		</>
	);
};

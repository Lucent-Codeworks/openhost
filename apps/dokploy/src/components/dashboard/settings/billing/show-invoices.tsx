import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import type Stripe from "stripe";
import { api, type RouterOutputs } from "~/utils/api";

type Invoice = RouterOutputs["stripe"]["getInvoices"][number];

const formatDate = (timestamp: number | null) => {
	if (!timestamp) return "-";
	return new Date(timestamp * 1000).toLocaleDateString("en-US", {
		year: "numeric",
		month: "short",
		day: "numeric",
	});
};

const formatAmount = (amount: number, currency: string) =>
	new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: currency.toUpperCase(),
	}).format(amount / 100);

const STATUS: Record<
	Stripe.Invoice.Status,
	{ label: string; type: StatusIndicatorProps.Type }
> = {
	paid: { label: "Paid", type: "success" },
	open: { label: "Open", type: "pending" },
	draft: { label: "Draft", type: "stopped" },
	void: { label: "Void", type: "error" },
	uncollectible: { label: "Uncollectible", type: "error" },
};

const InvoiceStatus = ({
	status,
}: {
	status: Stripe.Invoice.Status | null;
}) => {
	const config = status
		? (STATUS[status] ?? { label: status, type: "info" as const })
		: { label: "Unknown", type: "info" as const };
	return <StatusIndicator type={config.type}>{config.label}</StatusIndicator>;
};

const COLUMNS: TableProps.ColumnDefinition<Invoice>[] = [
	{
		id: "number",
		header: "Invoice",
		isRowHeader: true,
		cell: (i) => i.number || i.id.slice(0, 12),
	},
	{
		id: "created",
		header: "Date",
		sortingComparator: (a, b) => (a.created ?? 0) - (b.created ?? 0),
		cell: (i) => formatDate(i.created),
	},
	{
		id: "due",
		header: "Due date",
		sortingComparator: (a, b) => (a.dueDate ?? 0) - (b.dueDate ?? 0),
		cell: (i) => formatDate(i.dueDate),
	},
	{
		id: "amount",
		header: "Amount",
		sortingComparator: (a, b) => a.amountDue - b.amountDue,
		cell: (i) => formatAmount(i.amountDue, i.currency),
	},
	{
		id: "status",
		header: "Status",
		cell: (i) => <InvoiceStatus status={i.status} />,
	},
];

export const ShowInvoices = () => {
	const {
		data: invoices,
		isPending,
		isFetching,
		refetch,
	} = api.stripe.getInvoices.useQuery();

	const { items, collectionProps } = useCollection(invoices ?? [], {
		selection: { trackBy: "id", keepSelection: false },
		sorting: {},
	});
	const selected = collectionProps.selectedItems?.[0];

	return (
		<Table
			{...collectionProps}
			trackBy="id"
			selectionType="single"
			ariaLabels={{
				selectionGroupLabel: "Invoice selection",
				itemSelectionLabel: (_, i) => `Select ${i.number || i.id}`,
			}}
			items={items}
			loading={isPending}
			loadingText="Loading invoices"
			columnDefinitions={COLUMNS}
			header={
				<Header
					variant="h2"
					counter={isPending ? undefined : `(${invoices?.length ?? 0})`}
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								iconName="refresh"
								ariaLabel="Refresh invoices"
								loading={isFetching && !isPending}
								onClick={() => void refetch()}
							/>
							<ButtonDropdown
								disabled={!selected}
								items={[
									{
										id: "view",
										text: "View invoice",
										external: true,
										disabled: !selected?.hostedInvoiceUrl,
									},
									{
										id: "download",
										text: "Download PDF",
										iconName: "download",
										disabled: !selected?.invoicePdf,
									},
								]}
								onItemClick={({ detail }) => {
									const url =
										detail.id === "view"
											? selected?.hostedInvoiceUrl
											: selected?.invoicePdf;
									if (url) window.open(url, "_blank");
								}}
							>
								Actions
							</ButtonDropdown>
						</SpaceBetween>
					}
				>
					Invoices
				</Header>
			}
			empty={
				<Box textAlign="center" color="inherit">
					<SpaceBetween size="xxs">
						<b>No invoices</b>
						<Box variant="p" color="inherit">
							Your invoices will appear here once you have a subscription.
						</Box>
					</SpaceBetween>
				</Box>
			}
		/>
	);
};

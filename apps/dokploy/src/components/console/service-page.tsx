import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import ButtonDropdown, {
	type ButtonDropdownProps,
} from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Tabs from "@cloudscape-design/components/tabs";
import type { ServiceType } from "@dokploy/server/db/schema";
import { type ReactNode, useState } from "react";
import { DeleteService } from "~/components/dashboard/compose/delete-service";
import type { EditServiceModalProps } from "~/components/dashboard/shared/edit-service-modal";
import { TransferService } from "~/components/dashboard/shared/transfer-service";
import { api } from "~/utils/api";
import { useFollow } from "./use-follow";

export type ServiceTab = {
	id: string;
	label: string;
	content: ReactNode;
	show?: boolean;
};

type Props = {
	title: ReactNode;
	description?: string | null;
	actions?: ReactNode;
	/** Set while the service's server is disabled; hides the tabs. */
	inactiveServer?: string | null;
	details?: ReactNode;
	tabs: ServiceTab[];
	activeTabId: string;
	onTabChange: (id: string) => void;
};

/** The detail page of a service: heading, summary and tabbed sections. */
export const ServicePage = ({
	title,
	description,
	actions,
	inactiveServer,
	details,
	tabs,
	activeTabId,
	onTabChange,
}: Props) => {
	const follow = useFollow();
	const visible = tabs.filter((tab) => tab.show !== false);
	return (
		<SpaceBetween size="l">
			<Header
				variant="h1"
				description={description || undefined}
				actions={actions}
			>
				{title}
			</Header>
			{inactiveServer && (
				<Alert type="warning" header={`${inactiveServer} is inactive`}>
					This service can't be deployed or managed until its server is active
					again. Your plan doesn't include enough servers.{" "}
					<Link href="/dashboard/settings/billing" onFollow={follow}>
						Go to billing
					</Link>
				</Alert>
			)}
			{details}
			{!inactiveServer && (
				<Tabs
					activeTabId={
						visible.some((tab) => tab.id === activeTabId)
							? activeTabId
							: visible[0]?.id
					}
					onChange={({ detail }) => onTabChange(detail.activeTabId)}
					tabs={visible.map(({ id, label, content }) => ({
						id,
						label,
						content,
					}))}
				/>
			)}
		</SpaceBetween>
	);
};

export const ServicePageLoading = () => (
	<Box textAlign="center" padding="xxl">
		<Spinner size="large" />
	</Box>
);

/**
 * Edit, Move and Delete for a service, gated by the viewer's permissions.
 * `edit` renders the service's own edit modal with the props it is given.
 */
export const ServiceActionsMenu = ({
	id,
	type,
	serverId,
	edit,
	extraItems = [],
	onExtraItem,
}: {
	id: string;
	type: ServiceType;
	serverId?: string | null;
	edit: (props: Required<Omit<EditServiceModalProps, "children">>) => ReactNode;
	extraItems?: ButtonDropdownProps.ItemOrGroup[];
	onExtraItem?: (id: string) => void;
}) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<"edit" | "transfer" | "delete" | null>(
		null,
	);
	const canEdit = !!permissions?.service.create;
	const canDelete = !!permissions?.service.delete;
	const items: ButtonDropdownProps.ItemOrGroup[] = [
		...extraItems,
		{ id: "edit", text: "Edit name and description", disabled: !canEdit },
		{ id: "transfer", text: "Move to another server", disabled: !canEdit },
		{ id: "delete", text: "Delete", disabled: !canDelete },
	];
	const dialogProps = (name: typeof dialog) => ({
		open: dialog === name,
		onOpenChange: (open: boolean) => setDialog(open ? name : null),
	});

	return (
		<>
			<ButtonDropdown
				items={items}
				onItemClick={({ detail }) => {
					if (["edit", "transfer", "delete"].includes(detail.id)) {
						setDialog(detail.id as "edit" | "transfer" | "delete");
					} else {
						onExtraItem?.(detail.id);
					}
				}}
			>
				Actions
			</ButtonDropdown>
			{canEdit && edit(dialogProps("edit"))}
			{canEdit && (
				<TransferService
					id={id}
					type={type}
					serverId={serverId}
					{...dialogProps("transfer")}
				/>
			)}
			{canDelete && (
				<DeleteService id={id} type={type} {...dialogProps("delete")} />
			)}
		</>
	);
};

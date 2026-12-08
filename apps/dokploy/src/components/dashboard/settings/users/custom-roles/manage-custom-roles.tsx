import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import Toggle from "@cloudscape-design/components/toggle";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type CustomRole = RouterOutputs["customRole"]["all"][number];
type Permissions = Record<string, string[]>;

const humanize = (value: string) => {
	const words = value.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
	return words.charAt(0).toUpperCase() + words.slice(1);
};

const countGrants = (permissions: Permissions) =>
	Object.values(permissions).reduce((sum, actions) => sum + actions.length, 0);

interface RoleDialogProps {
	role: CustomRole | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

const RoleDialog = ({ role, open, onOpenChange }: RoleDialogProps) => {
	const utils = api.useUtils();
	const { data: catalog } = api.customRole.catalog.useQuery(undefined, {
		enabled: open,
	});
	const create = api.customRole.create.useMutation();
	const update = api.customRole.update.useMutation();
	const [name, setName] = useState(role?.role ?? "");
	const [permissions, setPermissions] = useState<Permissions>(
		role?.permissions ?? {},
	);
	const [domains, setDomains] = useState(
		(role?.allowedDomains ?? []).join("\n"),
	);
	const [requireHttps, setRequireHttps] = useState(role?.requireHttps ?? false);
	const isPending = create.isPending || update.isPending;

	const toggle = (resource: string, action: string, checked: boolean) => {
		setPermissions((current) => {
			const actions = new Set(current[resource] ?? []);
			if (checked) actions.add(action);
			else actions.delete(action);
			return { ...current, [resource]: [...actions] };
		});
	};

	const toggleAll = (resource: string, actions: string[], checked: boolean) => {
		setPermissions((current) => ({
			...current,
			[resource]: checked ? actions : [],
		}));
	};

	const handleSubmit = async () => {
		const values = {
			role: name.trim(),
			permissions,
			allowedDomains: domains
				.split(/[\s,]+/)
				.map((d) => d.trim())
				.filter(Boolean),
			requireHttps,
		};
		try {
			if (role) {
				await update.mutateAsync({ ...values, currentRole: role.role });
			} else {
				await create.mutateAsync(values);
			}
			await utils.customRole.all.invalidate();
			notify("success", { header: role ? "Role updated" : "Role created" });
			onOpenChange(false);
		} catch (err) {
			notify("error", {
				header: "Couldn't save the role",
				content: err instanceof Error ? err.message : undefined,
			});
		}
	};

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header={role ? `Edit ${role.role}` : "Create role"}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel={role ? "Save" : "Create role"}
					onPrimary={handleSubmit}
					loading={isPending}
					disabled={!name.trim() || !catalog}
				/>
			}
		>
			<SpaceBetween size="l">
				<Box color="text-body-secondary">
					Members with this role get exactly the permissions selected below.
					Project, environment and service access is still set per member.
				</Box>
				<FormField
					label="Name"
					constraintText={
						role && role.memberCount > 0 && name.trim() !== role.role
							? `Renaming updates the ${role.memberCount} member(s) and pending invitations that use this role.`
							: undefined
					}
				>
					<Input
						value={name}
						placeholder="Deployer"
						onChange={({ detail }) => setName(detail.value.slice(0, 50))}
					/>
				</FormField>
				<FormField label="Permissions" stretch>
					<Table
						variant="embedded"
						loading={!catalog}
						loadingText="Loading permissions"
						items={catalog ?? []}
						trackBy="resource"
						columnDefinitions={[
							{
								id: "resource",
								header: "Resource",
								cell: ({ resource, actions }) => {
									const granted = permissions[resource] ?? [];
									const all = actions.every((a) => granted.includes(a));
									return (
										<Checkbox
											checked={all}
											indeterminate={granted.length > 0 && !all}
											onChange={({ detail }) =>
												toggleAll(resource, actions, detail.checked)
											}
										>
											{humanize(resource)}
										</Checkbox>
									);
								},
							},
							{
								id: "actions",
								header: "Actions",
								cell: ({ resource, actions }) => {
									const granted = permissions[resource] ?? [];
									return (
										<SpaceBetween direction="horizontal" size="m">
											{actions.map((action) => (
												<Checkbox
													key={action}
													checked={granted.includes(action)}
													onChange={({ detail }) =>
														toggle(resource, action, detail.checked)
													}
												>
													{humanize(action)}
												</Checkbox>
											))}
										</SpaceBetween>
									);
								},
							},
						]}
					/>
				</FormField>
				<FormField
					label={
						<span>
							Allowed domains <i>- optional</i>
						</span>
					}
					description="One wildcard per line. Members with this role can only add domains that match one of them."
				>
					<Textarea
						rows={3}
						value={domains}
						placeholder={"*.example.com\n*.staging.example.com"}
						onChange={({ detail }) => setDomains(detail.value)}
					/>
				</FormField>
				<FormField description="Domains added by this role must use HTTPS.">
					<Toggle
						checked={requireHttps}
						onChange={({ detail }) => setRequireHttps(detail.checked)}
					>
						Require HTTPS
					</Toggle>
				</FormField>
			</SpaceBetween>
		</Modal>
	);
};

export const ManageCustomRoles = () => {
	const utils = api.useUtils();
	const { data: roles, isPending } = api.customRole.all.useQuery();
	const remove = api.customRole.delete.useMutation();
	const [editing, setEditing] = useState<CustomRole | null>(null);
	const [selectedRole, setSelectedRole] = useState<string | null>(null);
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [dialogOpen, setDialogOpen] = useState(false);
	// Remount the dialog per open so its form starts from the selected role.
	const [dialogKey, setDialogKey] = useState(0);

	const openDialog = (role: CustomRole | null) => {
		setEditing(role);
		setDialogKey((key) => key + 1);
		setDialogOpen(true);
	};

	const handleDelete = async (role: string) => {
		setSelectedRole(null);
		try {
			await remove.mutateAsync({ role });
			await utils.customRole.all.invalidate();
			notify("success", { header: "Role deleted" });
		} catch (err) {
			notify("error", {
				header: "Couldn't delete the role",
				content: err instanceof Error ? err.message : undefined,
			});
		}
	};

	const sorted = useMemo(
		() => [...(roles ?? [])].sort((a, b) => a.role.localeCompare(b.role)),
		[roles],
	);

	const selected = sorted.find((r) => r.role === selectedRole) ?? null;

	return (
		<>
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading roles"
				items={sorted}
				trackBy="role"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedRole(detail.selectedItems[0]?.role ?? null)
				}
				header={
					<Header
						counter={`(${sorted.length})`}
						description="Roles with exactly the permissions your team needs. Assign them when inviting users or changing a user's role."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									disabled={!selected || (selected?.memberCount ?? 0) > 0}
									disabledReason={
										selected && selected.memberCount > 0
											? "Change the role of its members before deleting it."
											: undefined
									}
									loading={remove.isPending}
									onClick={() => setDeleteOpen(true)}
								>
									Delete
								</Button>
								<Button
									disabled={!selected}
									onClick={() => selected && openDialog(selected)}
								>
									Edit
								</Button>
								<Button variant="primary" onClick={() => openDialog(null)}>
									Create role
								</Button>
							</SpaceBetween>
						}
					>
						Custom roles
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						No custom roles yet.
					</Box>
				}
				columnDefinitions={[
					{
						id: "role",
						header: "Role",
						cell: (r) => r.role,
						isRowHeader: true,
					},
					{
						id: "permissions",
						header: "Permissions",
						cell: (r) => countGrants(r.permissions),
					},
					{ id: "members", header: "Members", cell: (r) => r.memberCount },
					{
						id: "domains",
						header: "Allowed domains",
						cell: (r) =>
							r.allowedDomains.length > 0 ? r.allowedDomains.join(", ") : "Any",
					},
					{
						id: "https",
						header: "HTTPS",
						cell: (r) =>
							r.requireHttps ? (
								<StatusIndicator type="success">Required</StatusIndicator>
							) : (
								"Optional"
							),
					},
				]}
			/>
			<RoleDialog
				key={dialogKey}
				role={editing}
				open={dialogOpen}
				onOpenChange={setDialogOpen}
			/>
			<DialogAction
				open={deleteOpen}
				onOpenChange={setDeleteOpen}
				title={`Delete ${selected?.role ?? "role"}?`}
				confirmLabel="Delete"
				description="This role is removed. This can't be undone."
				onClick={() => selected && handleDelete(selected.role)}
			/>
		</>
	);
};

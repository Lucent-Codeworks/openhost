import { Loader2, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "~/components/shared/dialog-action";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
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
			toast.success(role ? "Role updated" : "Role created");
			onOpenChange(false);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save role");
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>
						{role ? `Edit ${role.role}` : "Create role"}
					</DialogTitle>
					<DialogDescription>
						Members with this role get exactly the permissions selected below.
						Project, environment and service access is still controlled per
						member.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-6">
					<div className="space-y-2">
						<Label htmlFor="role-name">Name</Label>
						<Input
							id="role-name"
							value={name}
							maxLength={50}
							placeholder="e.g. Deployer"
							onChange={(e) => setName(e.target.value)}
						/>
						{role && role.memberCount > 0 && name.trim() !== role.role && (
							<p className="text-xs text-muted-foreground">
								Renaming updates the {role.memberCount} member(s) and any
								pending invitations that use this role.
							</p>
						)}
					</div>
					<div className="space-y-2">
						<Label>Permissions</Label>
						{!catalog ? (
							<div className="flex items-center gap-2 text-sm text-muted-foreground">
								<Loader2 className="size-4 animate-spin" />
								Loading permissions...
							</div>
						) : (
							<div className="rounded-md border divide-y">
								{catalog.map(({ resource, actions }) => {
									const granted = permissions[resource] ?? [];
									const all = actions.every((a) => granted.includes(a));
									const some = granted.length > 0 && !all;
									return (
										<div
											key={resource}
											className="flex flex-wrap items-center gap-x-6 gap-y-2 px-3 py-2"
										>
											<div className="flex w-48 items-center gap-2">
												<Checkbox
													id={`perm-${resource}`}
													checked={all ? true : some ? "indeterminate" : false}
													onCheckedChange={(checked) =>
														toggleAll(resource, actions, checked === true)
													}
												/>
												<Label htmlFor={`perm-${resource}`}>
													{humanize(resource)}
												</Label>
											</div>
											<div className="flex flex-wrap gap-x-4 gap-y-1">
												{actions.map((action) => (
													<div
														key={action}
														className="flex items-center gap-1.5"
													>
														<Checkbox
															id={`perm-${resource}-${action}`}
															checked={granted.includes(action)}
															onCheckedChange={(checked) =>
																toggle(resource, action, checked === true)
															}
														/>
														<Label
															htmlFor={`perm-${resource}-${action}`}
															className="font-normal text-muted-foreground"
														>
															{humanize(action)}
														</Label>
													</div>
												))}
											</div>
										</div>
									);
								})}
							</div>
						)}
					</div>
					<div className="space-y-2">
						<Label htmlFor="role-domains">Allowed domains</Label>
						<Textarea
							id="role-domains"
							rows={3}
							value={domains}
							placeholder={"*.example.com\n*.staging.example.com"}
							onChange={(e) => setDomains(e.target.value)}
						/>
						<p className="text-xs text-muted-foreground">
							Optional. One wildcard per line. When set, members with this role
							can only add domains that match one of them.
						</p>
					</div>
					<div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2">
						<div>
							<Label htmlFor="role-require-https">Require HTTPS</Label>
							<div className="text-xs text-muted-foreground">
								Domains added by this role must use HTTPS.
							</div>
						</div>
						<Switch
							id="role-require-https"
							checked={requireHttps}
							onCheckedChange={setRequireHttps}
						/>
					</div>
				</div>
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button
						onClick={handleSubmit}
						disabled={isPending || !name.trim() || !catalog}
					>
						{isPending && <Loader2 className="size-4 animate-spin" />}
						{role ? "Save changes" : "Create role"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

export const ManageCustomRoles = () => {
	const utils = api.useUtils();
	const { data: roles, isPending } = api.customRole.all.useQuery();
	const remove = api.customRole.delete.useMutation();
	const [editing, setEditing] = useState<CustomRole | null>(null);
	const [dialogOpen, setDialogOpen] = useState(false);
	// Remount the dialog per open so its form starts from the selected role.
	const [dialogKey, setDialogKey] = useState(0);

	const openDialog = (role: CustomRole | null) => {
		setEditing(role);
		setDialogKey((key) => key + 1);
		setDialogOpen(true);
	};

	const handleDelete = async (role: string) => {
		try {
			await remove.mutateAsync({ role });
			await utils.customRole.all.invalidate();
			toast.success("Role deleted");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to delete role");
		}
	};

	const sorted = useMemo(
		() => [...(roles ?? [])].sort((a, b) => a.role.localeCompare(b.role)),
		[roles],
	);

	return (
		<div className="w-full">
			<Card className="h-full bg-sidebar p-1.5 sm:p-2.5 rounded-xl max-w-5xl mx-auto">
				<div className="rounded-xl bg-background shadow-md">
					<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
						<div className="space-y-1.5">
							<CardTitle className="text-xl flex flex-row gap-2">
								<ShieldCheck className="size-6 text-muted-foreground self-center" />
								Custom Roles
							</CardTitle>
							<CardDescription>
								Define roles with exactly the permissions your team needs, then
								assign them when inviting users or changing a user's role.
							</CardDescription>
						</div>
						<Button onClick={() => openDialog(null)}>
							<Plus className="size-4" />
							Create role
						</Button>
					</CardHeader>
					<CardContent className="px-3 sm:px-6 py-8 border-t">
						{isPending ? (
							<div className="flex items-center justify-center gap-2 text-sm text-muted-foreground min-h-[10vh]">
								<span>Loading...</span>
								<Loader2 className="size-4 animate-spin" />
							</div>
						) : sorted.length === 0 ? (
							<div className="flex flex-col items-center justify-center gap-2 min-h-[10vh] text-sm text-muted-foreground">
								<ShieldCheck className="size-8" />
								No custom roles yet.
							</div>
						) : (
							<div className="divide-y rounded-md border">
								{sorted.map((role) => (
									<div
										key={role.role}
										className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
									>
										<div className="flex flex-col gap-1">
											<span className="font-medium">{role.role}</span>
											<div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
												<span>
													{countGrants(role.permissions)} permission
													{countGrants(role.permissions) === 1 ? "" : "s"}
												</span>
												<span>·</span>
												<span>
													{role.memberCount} member
													{role.memberCount === 1 ? "" : "s"}
												</span>
												{role.allowedDomains.length > 0 && (
													<Badge variant="secondary">
														Domains: {role.allowedDomains.join(", ")}
													</Badge>
												)}
												{role.requireHttps && (
													<Badge variant="secondary">HTTPS only</Badge>
												)}
											</div>
										</div>
										<div className="flex items-center gap-1">
											<Button
												variant="ghost"
												size="icon"
												aria-label={`Edit ${role.role}`}
												onClick={() => openDialog(role)}
											>
												<Pencil className="size-4" />
											</Button>
											<DialogAction
												title={`Delete ${role.role}?`}
												description={
													role.memberCount > 0
														? `${role.memberCount} member(s) still have this role. Change their role before deleting it.`
														: "This role will be removed. This cannot be undone."
												}
												disabled={role.memberCount > 0 || remove.isPending}
												onClick={() => handleDelete(role.role)}
											>
												<Button
													variant="ghost"
													size="icon"
													aria-label={`Delete ${role.role}`}
												>
													<Trash2 className="size-4 text-destructive" />
												</Button>
											</DialogAction>
										</div>
									</div>
								))}
							</div>
						)}
					</CardContent>
				</div>
			</Card>
			<RoleDialog
				key={dialogKey}
				role={editing}
				open={dialogOpen}
				onOpenChange={setDialogOpen}
			/>
		</div>
	);
};

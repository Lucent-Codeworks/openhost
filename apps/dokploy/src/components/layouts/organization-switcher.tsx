import { Link } from "@tanstack/react-router";
import { Bell, Star, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "~/components/ui/command";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import { authClient } from "~/lib/auth-client";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import { AddOrganization } from "../dashboard/organization/handle-organization";
import { DialogAction } from "../shared/dialog-action";
import { Logo } from "../shared/logo";
import { Button } from "../ui/button";

type Placement = {
	side?: "top" | "right" | "bottom" | "left";
	align?: "start" | "center" | "end";
};

export function OrganizationSwitcher({
	children,
	side = "right",
	align = "start",
}: Placement & { children: ReactNode }) {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: user } = api.user.get.useQuery();
	const { data: session } = api.user.session.useQuery();
	const { data: organizations, refetch } = api.organization.all.useQuery();
	const { mutateAsync: deleteOrganization, isPending: isRemoving } =
		api.organization.delete.useMutation();
	const { mutateAsync: setDefaultOrganization, isPending: isSettingDefault } =
		api.organization.setDefault.useMutation();
	const [open, setOpen] = useState(false);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>{children}</PopoverTrigger>
			<PopoverContent
				className="w-96 p-0"
				align={align}
				side={side}
				sideOffset={4}
			>
				<Command>
					<CommandInput placeholder="Search organizations..." className="h-9" />
					<CommandList className="max-h-[min(60vh,24rem)]">
						<CommandEmpty>No organizations found.</CommandEmpty>
						<CommandGroup heading="Organizations">
							{organizations?.map((org) => {
								const isDefault = org.members?.[0]?.isDefault ?? false;
								return (
									<CommandItem
										key={org.id}
										value={org.name}
										onSelect={async () => {
											setOpen(false);
											await authClient.organization.setActive({
												organizationId: org.id,
											});
											window.location.reload();
										}}
										className="flex items-center justify-between gap-1"
									>
										<div className="flex min-w-0 flex-1 items-center gap-2">
											<div className="flex size-6 shrink-0 items-center justify-center rounded-sm border">
												<Logo
													className="size-5"
													logoUrl={org.logo ?? undefined}
												/>
											</div>
											<span className="truncate">{org.name}</span>
										</div>

										<div
											className="flex shrink-0 items-center gap-2"
											onClick={(e) => e.stopPropagation()}
											onKeyDown={(e) => e.stopPropagation()}
										>
											<Button
												variant="ghost"
												size="icon"
												className={cn(
													"group",
													isDefault
														? "hover:bg-yellow-500/10"
														: "hover:bg-blue-500/10",
												)}
												isLoading={isSettingDefault && !isDefault}
												disabled={isDefault}
												onClick={async (e) => {
													if (isDefault) return;
													e.stopPropagation();
													await setDefaultOrganization({
														organizationId: org.id,
													})
														.then(() => {
															refetch();
															toast.success("Default organization updated");
														})
														.catch((error) => {
															toast.error(
																error?.message ||
																	"Error setting default organization",
															);
														});
												}}
												title={
													isDefault ? "Default organization" : "Set as default"
												}
											>
												{isDefault ? (
													<Star
														fill="#eab308"
														stroke="#eab308"
														className="size-4 text-yellow-500"
													/>
												) : (
													<Star
														fill="none"
														stroke="currentColor"
														className="size-4 text-gray-400 group-hover:text-blue-500 transition-colors"
													/>
												)}
											</Button>
											{org.ownerId === session?.user?.id && (
												<>
													<AddOrganization organizationId={org.id} />
													<DialogAction
														title="Delete Organization"
														description="Are you sure you want to delete this organization?"
														type="destructive"
														onClick={async () => {
															await deleteOrganization({
																organizationId: org.id,
															})
																.then(() => {
																	refetch();
																	toast.success(
																		"Organization deleted successfully",
																	);
																})
																.catch((error) => {
																	toast.error(
																		error?.message ||
																			"Error deleting organization",
																	);
																});
														}}
													>
														<Button
															variant="ghost"
															size="icon"
															className="group hover:bg-red-500/10"
															isLoading={isRemoving}
														>
															<Trash2 className="size-4 text-primary group-hover:text-red-500" />
														</Button>
													</DialogAction>
												</>
											)}
										</div>
									</CommandItem>
								);
							})}
						</CommandGroup>
					</CommandList>
					{(isCloud || user?.isInstanceOwner) && (
						<div className="border-t p-1">
							<AddOrganization />
						</div>
					)}
				</Command>
			</PopoverContent>
		</Popover>
	);
}

export function InvitationsBell({
	buttonClassName,
	side = "right",
	align = "start",
}: Placement & { buttonClassName?: string }) {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { refetch: refetchOrganizations } = api.organization.all.useQuery();
	const { data: invitations, refetch: refetchInvitations } =
		api.user.getInvitations.useQuery();
	const { data: ownershipTransfer } = api.ownershipTransfer.incoming.useQuery(
		undefined,
		{ enabled: isCloud === false },
	);
	const pendingCount = (invitations?.length ?? 0) + (ownershipTransfer ? 1 : 0);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className={cn("relative", buttonClassName)}
					aria-label="Pending invitations"
				>
					<Bell className="size-4" />
					{pendingCount > 0 && (
						<span className="absolute top-0 right-0 flex size-4 items-center justify-center rounded-full bg-blue-500 text-xs text-white">
							{pendingCount}
						</span>
					)}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align} side={side} className="w-80">
				<DropdownMenuLabel>Pending Invitations</DropdownMenuLabel>
				<div className="flex flex-col gap-2">
					{ownershipTransfer && (
						<DropdownMenuItem
							asChild
							className="flex flex-col items-start gap-1 p-3"
						>
							<Link to="/ownership-transfer">
								<div className="font-medium">Instance ownership transfer</div>
								<div className="text-xs text-muted-foreground break-words">
									From: {ownershipTransfer.fromUser.email}
								</div>
								<div className="text-xs text-muted-foreground">
									Expires:{" "}
									{new Date(ownershipTransfer.expiresAt).toLocaleString()}
								</div>
							</Link>
						</DropdownMenuItem>
					)}
					{invitations && invitations.length > 0 ? (
						invitations.map((invitation) => (
							<div key={invitation.id} className="flex flex-col gap-2">
								<DropdownMenuItem
									className="flex flex-col items-start gap-1 p-3"
									onSelect={(e) => e.preventDefault()}
								>
									<div className="font-medium">
										{invitation?.organization?.name}
									</div>
									<div className="text-xs text-muted-foreground">
										Expires: {new Date(invitation.expiresAt).toLocaleString()}
									</div>
									<div className="text-xs text-muted-foreground">
										Role: {invitation.role}
									</div>
								</DropdownMenuItem>
								<DialogAction
									title="Accept Invitation"
									description="Are you sure you want to accept this invitation?"
									type="default"
									onClick={async () => {
										const { error } =
											await authClient.organization.acceptInvitation({
												invitationId: invitation.id,
											});

										if (error) {
											toast.error(
												error.message || "Error accepting invitation",
											);
										} else {
											toast.success("Invitation accepted successfully");
											await refetchInvitations();
											await refetchOrganizations();
										}
									}}
								>
									<Button size="sm" variant="secondary">
										Accept Invitation
									</Button>
								</DialogAction>
							</div>
						))
					) : pendingCount === 0 ? (
						<DropdownMenuItem disabled>No pending invitations</DropdownMenuItem>
					) : null}
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

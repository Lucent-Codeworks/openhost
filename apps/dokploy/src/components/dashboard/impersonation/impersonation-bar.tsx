import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { Logo } from "~/components/shared/logo";
import { authClient } from "~/lib/auth-client";
import { withSensitiveVerification } from "~/lib/sensitive-action";
import { api } from "~/utils/api";
import { DeleteAccountByEmail } from "./delete-account-by-email";

type User = typeof authClient.$Infer.Session.user;

const fullName = (u?: { name?: string | null; lastName?: string | null }) =>
	`${u?.name ?? ""} ${u?.lastName ?? ""}`.trim();

const CopyId = ({ value }: { value?: string | null }) =>
	value ? (
		<CopyToClipboard
			variant="inline"
			textToCopy={value}
			textToDisplay={value.slice(0, 8)}
			copySuccessText="Copied"
			copyErrorText="Couldn't copy"
		/>
	) : (
		"-"
	);

export const ImpersonationBar = () => {
	const [users, setUsers] = useState<User[]>([]);
	const [selectedUser, setSelectedUser] = useState<User | null>(null);
	const [isImpersonating, setIsImpersonating] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [showBar, setShowBar] = useState(false);
	const { data } = api.user.get.useQuery();

	const fetchUsers = async (search?: string) => {
		try {
			const session = await authClient.getSession();
			if (session?.data?.session?.impersonatedBy) {
				return;
			}
			setIsLoading(true);
			const response = await authClient.admin.listUsers({
				query: {
					limit: 30,
					...(search && {
						searchField: "email",
						searchOperator: "contains",
						searchValue: search,
					}),
				},
			});

			const filteredUsers = response.data?.users.filter(
				// @ts-expect-error
				(user) => user.allowImpersonation && data?.user?.email !== user.email,
			);

			if (!response.error) {
				// @ts-expect-error
				setUsers(filteredUsers || []);
			}
		} catch (error) {
			console.error("Error fetching users:", error);
			notify("error", { header: "Couldn't load users" });
		} finally {
			setIsLoading(false);
		}
	};

	const handleImpersonate = async () => {
		if (!selectedUser) return;

		try {
			const { error } = await withSensitiveVerification(() =>
				authClient.admin.impersonateUser({ userId: selectedUser.id }),
			);
			if (error) {
				notify("error", {
					header: "Couldn't impersonate the user",
					content: error.message,
				});
				return;
			}
			setIsImpersonating(true);

			notify("success", {
				header: `Viewing as ${fullName(selectedUser) || selectedUser.email}`,
			});
			window.location.reload();
		} catch (error) {
			console.error("Error impersonating user:", error);
			notify("error", { header: "Couldn't impersonate the user" });
		}
	};

	const handleStopImpersonating = async () => {
		try {
			await authClient.admin.stopImpersonating();
			setIsImpersonating(false);
			setSelectedUser(null);
			setShowBar(false);
			notify("success", { header: "Stopped impersonating" });
			window.location.reload();
		} catch (error) {
			console.error("Error stopping impersonation:", error);
			notify("error", { header: "Couldn't stop impersonating" });
		}
	};

	useEffect(() => {
		const checkImpersonation = async () => {
			try {
				const session = await authClient.getSession();
				if (session?.data?.session?.impersonatedBy) {
					setIsImpersonating(true);
					setShowBar(true);
				}
			} catch (error) {
				console.error("Error checking impersonation status:", error);
			}
		};

		checkImpersonation();
		fetchUsers();
	}, []);

	const user = data?.user;

	return (
		<>
			<div className="fixed right-4 bottom-4 z-50">
				<Button
					variant={isImpersonating && !showBar ? "primary" : "normal"}
					iconName="settings"
					ariaLabel={
						isImpersonating ? "Impersonation controls" : "User impersonation"
					}
					onClick={() => setShowBar(!showBar)}
				/>
			</div>
			{showBar && (
				<div className="fixed right-0 bottom-0 left-0 z-40 p-2 pr-16">
					<Container>
						<SpaceBetween direction="horizontal" size="l" alignItems="center">
							<Logo className="h-8 w-8" />
							{!isImpersonating ? (
								<SpaceBetween direction="horizontal" size="xs">
									<div className="w-80">
										<Select
											selectedOption={
												selectedUser
													? {
															value: selectedUser.id,
															label:
																fullName(selectedUser) || selectedUser.email,
															description: selectedUser.email,
														}
													: null
											}
											onChange={({ detail }) =>
												setSelectedUser(
													users.find(
														(u) => u.id === detail.selectedOption.value,
													) ?? null,
												)
											}
											options={users.map((u) => ({
												value: u.id,
												label: fullName(u) || u.email,
												description: `${u.email} · ${u.role}`,
											}))}
											filteringType="manual"
											onLoadItems={({ detail }) =>
												fetchUsers(detail.filteringText)
											}
											statusType={isLoading ? "loading" : "finished"}
											loadingText="Loading users"
											empty="No users found"
											placeholder="Select a user to impersonate"
											filteringPlaceholder="Search by email"
										/>
									</div>
									<Button
										variant="primary"
										disabled={!selectedUser}
										onClick={handleImpersonate}
									>
										Impersonate
									</Button>
									<DeleteAccountByEmail />
								</SpaceBetween>
							) : (
								<>
									<SpaceBetween size="xxs">
										<StatusIndicator type="warning">
											Impersonating
										</StatusIndicator>
										<Box fontWeight="bold">
											{`${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() ||
												user?.email}
										</Box>
									</SpaceBetween>
									<KeyValuePairs
										columns={4}
										items={[
											{
												label: "Email",
												value: `${user?.email ?? "-"} · ${data?.role ?? ""}`,
											},
											{ label: "User ID", value: <CopyId value={data?.id} /> },
											{
												label: "Organization",
												value: <CopyId value={data?.organizationId} />,
											},
											{
												label: "Two-factor",
												value: (
													<StatusIndicator
														type={
															user?.twoFactorEnabled ? "success" : "stopped"
														}
													>
														{user?.twoFactorEnabled ? "Enabled" : "Disabled"}
													</StatusIndicator>
												),
											},
											...(user?.stripeCustomerId
												? [
														{
															label: "Stripe customer",
															value: <CopyId value={user.stripeCustomerId} />,
														},
													]
												: []),
											...(user?.stripeSubscriptionId
												? [
														{
															label: "Stripe subscription",
															value: (
																<CopyId value={user.stripeSubscriptionId} />
															),
														},
													]
												: []),
											...(user?.serversQuantity !== undefined
												? [{ label: "Servers", value: user.serversQuantity }]
												: []),
											...(data?.createdAt
												? [
														{
															label: "Created",
															value: format(
																new Date(data.createdAt),
																"MMM d, yyyy",
															),
														},
													]
												: []),
										]}
									/>
									<Button onClick={handleStopImpersonating}>
										Stop impersonating
									</Button>
								</>
							)}
						</SpaceBetween>
					</Container>
				</div>
			)}
		</>
	);
};

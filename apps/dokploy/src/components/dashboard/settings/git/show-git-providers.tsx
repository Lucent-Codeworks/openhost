import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown, {
	type ButtonDropdownProps,
} from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import Toggle from "@cloudscape-design/components/toggle";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { RelativeTime } from "~/components/console/shared/relative-time";
import {
	BitbucketIcon,
	GiteaIcon,
	GithubIcon,
	GitlabIcon,
} from "~/components/icons/data-tools-icons";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { DEFAULT_GITHUB_URL } from "~/utils/github-utils";
import { AddBitbucketProvider } from "./bitbucket/add-bitbucket-provider";
import { EditBitbucketProvider } from "./bitbucket/edit-bitbucket-provider";
import { AddGiteaProvider } from "./gitea/add-gitea-provider";
import { EditGiteaProvider } from "./gitea/edit-gitea-provider";
import { AddGithubProvider } from "./github/add-github-provider";
import { EditGithubProvider } from "./github/edit-github-provider";
import { AddGitlabProvider } from "./gitlab/add-gitlab-provider";
import { EditGitlabProvider } from "./gitlab/edit-gitlab-provider";

type GitProvider = RouterOutputs["gitProvider"]["getAll"][number];
type ProviderType = "github" | "gitlab" | "bitbucket" | "gitea";

const PROVIDERS: Record<
	ProviderType,
	{ label: string; Icon: (props: { className?: string }) => React.ReactNode }
> = {
	github: { label: "GitHub", Icon: GithubIcon },
	gitlab: { label: "GitLab", Icon: GitlabIcon },
	bitbucket: { label: "Bitbucket", Icon: BitbucketIcon },
	gitea: { label: "Gitea", Icon: GiteaIcon },
};

const providerOf = (p: GitProvider) =>
	PROVIDERS[p.providerType as ProviderType];

const needsSetup = (p: GitProvider) =>
	(p.providerType === "github" && !p.github?.isConfigured) ||
	(p.providerType === "gitlab" && !p.gitlab?.isConfigured);

// The GitHub app must be installed before it can be used; GitLab needs an
// OAuth authorization. Both are finished outside openhost.
const setupLink = (p: GitProvider) =>
	p.providerType === "github"
		? {
				href: `${p.github?.githubAppName}/installations/new?state=gh_setup:${p.github?.githubId}`,
				text: "Install the GitHub app",
				external: false,
			}
		: {
				href: `/api/providers/gitlab/authorize?gitlabId=${p.gitlab?.gitlabId}`,
				text: "Authorize GitLab",
				external: true,
			};

const NameCell = ({ provider }: { provider: GitProvider }) => {
	const meta = providerOf(provider);
	const customUrl =
		provider.providerType === "github" &&
		provider.github?.githubUrl &&
		provider.github.githubUrl !== DEFAULT_GITHUB_URL
			? provider.github.githubUrl
			: null;
	return (
		<div className="flex min-w-0 items-center gap-2">
			{meta && <meta.Icon className="size-5 shrink-0" />}
			<div className="min-w-0">
				<Box fontWeight="bold">{provider.name}</Box>
				{customUrl && (
					<Box variant="small" color="text-body-secondary">
						{customUrl}
					</Box>
				)}
			</div>
		</div>
	);
};

const StatusCell = ({ provider }: { provider: GitProvider }) => {
	if (needsSetup(provider)) {
		const link = setupLink(provider);
		return (
			<SpaceBetween direction="horizontal" size="xs">
				<StatusIndicator type="warning">Action required</StatusIndicator>
				<Link
					href={link.href}
					external={link.external}
					target={link.external ? "_blank" : undefined}
				>
					{link.text}
				</Link>
			</SpaceBetween>
		);
	}
	if (provider.providerType === "bitbucket" && provider.bitbucket?.isDeprecated)
		return <StatusIndicator type="warning">Deprecated</StatusIndicator>;
	return <StatusIndicator type="success">Connected</StatusIndicator>;
};

const ShareCell = ({
	provider,
	disabled,
	onChange,
}: {
	provider: GitProvider;
	disabled: boolean;
	onChange: (checked: boolean) => void;
}) => {
	if (!provider.isOwner) return <Badge color="grey">Shared with you</Badge>;
	return (
		<Toggle
			checked={provider.sharedWithOrganization}
			disabled={disabled}
			onChange={({ detail }) => onChange(detail.checked)}
			ariaLabel={`Share ${provider.name} with the organization`}
		>
			{provider.sharedWithOrganization ? "Shared" : "Private"}
		</Toggle>
	);
};

type Dialog =
	| { kind: "add"; type: ProviderType }
	| { kind: "edit" | "delete"; provider: GitProvider }
	| null;

export const ShowGitProviders = () => {
	const { data, isPending, isFetching, refetch } =
		api.gitProvider.getAll.useQuery();
	const { mutateAsync } = api.gitProvider.remove.useMutation();
	const { mutateAsync: toggleShare, isPending: isToggling } =
		api.gitProvider.toggleShare.useMutation();
	const { data: currentMember } = api.user.get.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const isOrgAdmin =
		currentMember?.role === "owner" || currentMember?.role === "admin";
	const canCreate = !!permissions?.gitProviders.create;
	const [dialog, setDialog] = useState<Dialog>(null);
	const close = (open: boolean) => !open && setDialog(null);

	const share = async (provider: GitProvider, checked: boolean) => {
		await toggleShare({
			gitProviderId: provider.gitProviderId,
			sharedWithOrganization: checked,
		})
			.then(() => {
				notify("success", {
					header: checked
						? `Shared ${provider.name} with the organization`
						: `Stopped sharing ${provider.name}`,
				});
				refetch();
			})
			.catch(() => {
				notify("error", { header: "Couldn't update sharing" });
			});
	};

	const columns: TableProps.ColumnDefinition<GitProvider>[] = [
		{
			id: "name",
			header: "Name",
			isRowHeader: true,
			sortingField: "name",
			cell: (p) => <NameCell provider={p} />,
		},
		{
			id: "type",
			header: "Type",
			sortingField: "providerType",
			cell: (p) => providerOf(p)?.label ?? p.providerType,
		},
		{
			id: "status",
			header: "Status",
			cell: (p) => <StatusCell provider={p} />,
		},
		{
			id: "sharing",
			header: "Shared with organization",
			cell: (p) => (
				<ShareCell
					provider={p}
					disabled={isToggling}
					onChange={(checked) => void share(p, checked)}
				/>
			),
		},
		{
			id: "created",
			header: "Created",
			sortingComparator: (a, b) =>
				new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
			cell: (p) => <RelativeTime date={p.createdAt} />,
		},
	];

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (item, text) => {
					const needle = text.toLowerCase();
					return [item.name, providerOf(item)?.label ?? item.providerType]
						.join(" ")
						.toLowerCase()
						.includes(needle);
				},
			},
			sorting: {},
			selection: { trackBy: "gitProviderId", keepSelection: false },
		});
	const selected = collectionProps.selectedItems?.[0];
	const total = data?.length ?? 0;
	const canManage = !!selected && (selected.isOwner || isOrgAdmin);
	// GitHub providers can only be edited once the app is installed.
	const canEdit =
		canManage &&
		!(selected?.providerType === "github" && !selected.github?.isConfigured);

	const actionItems: ButtonDropdownProps.ItemOrGroup[] = [
		{ id: "edit", text: "Edit", disabled: !canEdit },
		...(selected?.providerType === "github" && selected.github?.isConfigured
			? [
					{
						id: "open-app",
						text: "Open GitHub app",
						href: `${selected.github.githubAppName}`,
						external: true,
					},
				]
			: []),
		...(selected && needsSetup(selected)
			? [{ id: "setup", ...setupLink(selected) }]
			: []),
		{ id: "delete", text: "Delete", disabled: !canManage },
	];

	const addItems: ButtonDropdownProps.Item[] = (
		Object.keys(PROVIDERS) as ProviderType[]
	).map((type) => {
		const { label, Icon } = PROVIDERS[type];
		return { id: type, text: label, iconSvg: <Icon /> };
	});

	const addMenu = (
		<ButtonDropdown
			variant="primary"
			items={addItems}
			onItemClick={({ detail }) =>
				setDialog({ kind: "add", type: detail.id as ProviderType })
			}
		>
			Add provider
		</ButtonDropdown>
	);

	const editId = dialog?.kind === "edit" ? dialog.provider : null;

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				trackBy="gitProviderId"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "Git provider selection",
					itemSelectionLabel: (_, p) => `Select ${p.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading Git providers"
				columnDefinitions={columns}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={isPending ? undefined : `(${total})`}
						description="Connect GitHub, GitLab, Bitbucket or Gitea so openhost can read your repositories and deploy on push."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh Git providers"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={!selected}
									items={actionItems}
									onItemClick={({ detail }) => {
										if (!selected) return;
										if (detail.id === "edit" || detail.id === "delete")
											setDialog({ kind: detail.id, provider: selected });
									}}
								>
									Actions
								</ButtonDropdown>
								{canCreate && addMenu}
							</SpaceBetween>
						}
					>
						Git providers
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find Git providers"
						filteringAriaLabel="Find Git providers"
						countText={`${filteredItemsCount ?? 0} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No Git providers</b>
								<Box variant="p" color="inherit">
									Connect a provider to deploy from your repositories.
								</Box>
								{canCreate && addMenu}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Button onClick={() => actions.setFiltering("")}>
									Clear filter
								</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			<AddGithubProvider
				open={dialog?.kind === "add" && dialog.type === "github"}
				onOpenChange={close}
			/>
			<AddGitlabProvider
				open={dialog?.kind === "add" && dialog.type === "gitlab"}
				onOpenChange={close}
			/>
			<AddBitbucketProvider
				open={dialog?.kind === "add" && dialog.type === "bitbucket"}
				onOpenChange={close}
			/>
			<AddGiteaProvider
				open={dialog?.kind === "add" && dialog.type === "gitea"}
				onOpenChange={close}
			/>
			{editId?.github?.githubId && (
				<EditGithubProvider
					githubId={editId.github.githubId}
					open
					onOpenChange={close}
				/>
			)}
			{editId?.gitlab?.gitlabId && (
				<EditGitlabProvider
					gitlabId={editId.gitlab.gitlabId}
					open
					onOpenChange={close}
				/>
			)}
			{editId?.bitbucket?.bitbucketId && (
				<EditBitbucketProvider
					bitbucketId={editId.bitbucket.bitbucketId}
					open
					onOpenChange={close}
				/>
			)}
			{editId?.gitea?.giteaId && (
				<EditGiteaProvider
					giteaId={editId.gitea.giteaId}
					open
					onOpenChange={close}
				/>
			)}
			{dialog?.kind === "delete" && (
				<DialogAction
					open
					onOpenChange={close}
					title={`Delete ${dialog.provider.name}?`}
					confirmLabel="Delete"
					description={
						dialog.provider.sharedWithOrganization
							? "This provider is shared with the organization. Deleting it removes access for all members. You can't undo this action."
							: "Services that deploy from this provider will stop receiving updates. You can't undo this action."
					}
					onClick={async () => {
						await mutateAsync({ gitProviderId: dialog.provider.gitProviderId })
							.then(() => {
								notify("success", {
									header: `Deleted Git provider ${dialog.provider.name}`,
								});
								refetch();
							})
							.catch(() => {
								notify("error", { header: "Couldn't delete the Git provider" });
							});
					}}
				/>
			)}
		</>
	);
};

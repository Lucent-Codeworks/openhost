import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Cards from "@cloudscape-design/components/cards";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import Multiselect from "@cloudscape-design/components/multiselect";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import TextFilter from "@cloudscape-design/components/text-filter";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { warnSkippedDomains } from "~/components/shared/skipped-domains-toast";
import { api, type RouterOutputs } from "~/utils/api";
import {
	HOST_SERVER,
	toServerId,
	useServerOptions,
} from "./new-service-fields";

// The key predates the rename; changing it would drop saved base URLs.
const TEMPLATE_BASE_URL_KEY = "dokploy_template_base_url";
const DEFAULT_TEMPLATE_URL = "https://templates.dokploy.com/";

type Template = RouterOutputs["compose"]["templates"][number];

const loadBaseUrl = () => {
	try {
		return localStorage.getItem(TEMPLATE_BASE_URL_KEY) || undefined;
	} catch {
		return undefined;
	}
};

interface Props {
	environmentId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const AddTemplate = ({ environmentId, open, onOpenChange }: Props) => {
	const utils = api.useUtils();
	const [query, setQuery] = useState("");
	const [selectedTags, setSelectedTags] = useState<string[]>([]);
	const [bookmarksOnly, setBookmarksOnly] = useState(false);
	const [baseUrl, setBaseUrl] = useState<string | undefined>(loadBaseUrl);
	const [confirming, setConfirming] = useState<Template | null>(null);
	const { hasServers, showHost, options: serverOptions } = useServerOptions();
	const [serverId, setServerId] = useState<string>(HOST_SERVER);

	useEffect(() => {
		try {
			if (baseUrl) localStorage.setItem(TEMPLATE_BASE_URL_KEY, baseUrl);
			else localStorage.removeItem(TEMPLATE_BASE_URL_KEY);
		} catch {}
	}, [baseUrl]);

	const templates = api.compose.templates.useQuery(
		{ baseUrl },
		{ enabled: open },
	);
	const tags = api.compose.getTags.useQuery({ baseUrl }, { enabled: open });
	const { data: bookmarkIds = [], isLoading: isLoadingBookmarks } =
		api.user.getBookmarkedTemplates.useQuery(undefined, { enabled: open });

	const { mutateAsync: toggleBookmark } =
		api.user.toggleTemplateBookmark.useMutation({
			onMutate: async ({ templateId }) => {
				await utils.user.getBookmarkedTemplates.cancel();
				const previous = utils.user.getBookmarkedTemplates.getData();
				utils.user.getBookmarkedTemplates.setData(undefined, (old = []) =>
					old.includes(templateId)
						? old.filter((id) => id !== templateId)
						: [...old, templateId],
				);
				return { previous };
			},
			onError: (_error, _variables, context) => {
				if (context?.previous) {
					utils.user.getBookmarkedTemplates.setData(
						undefined,
						context.previous,
					);
				}
				notify("error", { header: "Couldn't update the bookmark" });
			},
		});

	const deploy = api.compose.deployTemplate.useMutation();

	const needle = query.toLowerCase();
	const items = (templates.data ?? []).filter(
		(template) =>
			(selectedTags.length === 0 ||
				template.tags.some((tag) => selectedTags.includes(tag))) &&
			(!needle ||
				template.name.toLowerCase().includes(needle) ||
				template.description.toLowerCase().includes(needle)) &&
			(!bookmarksOnly || bookmarkIds.includes(template.id)),
	);

	const logoUrl = (template: Template) =>
		`${baseUrl || DEFAULT_TEMPLATE_URL}/blueprints/${template.id}/${template.logo}`;

	const onConfirm = async () => {
		if (!confirming) return;
		const template = confirming;
		const id = notify("in-progress", { header: `Creating ${template.name}` });
		try {
			const { skippedDomains } = await deploy.mutateAsync({
				serverId: toServerId(serverId),
				environmentId,
				id: template.id,
				baseUrl,
			});
			notify("success", { id, header: `${template.name} created` });
			warnSkippedDomains(skippedDomains);
			await utils.environment.one.invalidate({ environmentId });
			setConfirming(null);
			onOpenChange(false);
		} catch (error) {
			notify("error", {
				id,
				header: `Couldn't create ${template.name}`,
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<>
			<Modal
				visible={open}
				onDismiss={() => onOpenChange(false)}
				size="max"
				header={
					<Header description="Deploy an open source application from a template.">
						Create from template
					</Header>
				}
			>
				<SpaceBetween size="l">
					{templates.isError && (
						<Alert type="error" header="Couldn't load templates">
							{templates.error?.message}
						</Alert>
					)}
					<Cards
						items={items}
						loading={templates.isLoading}
						loadingText="Loading templates"
						trackBy={(t) => `${t.id}-${t.version ?? "default"}`}
						cardsPerRow={[
							{ cards: 1 },
							{ minWidth: 600, cards: 2 },
							{ minWidth: 960, cards: 3 },
							{ minWidth: 1280, cards: 4 },
						]}
						filter={
							<SpaceBetween direction="horizontal" size="xs">
								<div className="min-w-64">
									<TextFilter
										filteringText={query}
										onChange={({ detail }) => setQuery(detail.filteringText)}
										filteringPlaceholder="Find templates"
										countText={`${items.length} matches`}
									/>
								</div>
								<div className="min-w-56">
									<Multiselect
										selectedOptions={selectedTags.map((tag) => ({
											value: tag,
											label: tag,
										}))}
										onChange={({ detail }) =>
											setSelectedTags(
												detail.selectedOptions.flatMap((o) =>
													o.value ? [o.value] : [],
												),
											)
										}
										options={(tags.data ?? []).map((tag) => ({
											value: tag,
											label: tag,
										}))}
										statusType={tags.isPending ? "loading" : "finished"}
										placeholder="Tags"
										filteringType="auto"
										tokenLimit={3}
									/>
								</div>
								<div className="min-w-72">
									<Input
										value={baseUrl ?? ""}
										onChange={({ detail }) =>
											setBaseUrl(detail.value || undefined)
										}
										placeholder="Template base URL (optional)"
										ariaLabel="Template base URL"
									/>
								</div>
								<Toggle
									checked={bookmarksOnly}
									onChange={({ detail }) => setBookmarksOnly(detail.checked)}
									disabled={isLoadingBookmarks}
								>
									Bookmarks only
								</Toggle>
							</SpaceBetween>
						}
						cardDefinition={{
							header: (template) => (
								<SpaceBetween
									direction="horizontal"
									size="xs"
									alignItems="center"
								>
									{/* biome-ignore lint/performance/noImgElement: logos come from the template registry */}
									<img
										src={logoUrl(template)}
										alt=""
										className="size-8 object-contain"
									/>
									<span>{template.name}</span>
									{template.version && <Badge>{template.version}</Badge>}
								</SpaceBetween>
							),
							sections: [
								{
									id: "description",
									content: (template) => (
										<Box color="text-body-secondary">
											<span className="line-clamp-4">
												{template.description}
											</span>
										</Box>
									),
								},
								{
									id: "tags",
									content: (template) =>
										template.tags.length > 0 ? (
											<SpaceBetween direction="horizontal" size="xxs">
												{template.tags.slice(0, 6).map((tag) => (
													<Badge key={tag} color="green">
														{tag}
													</Badge>
												))}
												{template.tags.length > 6 && (
													<Badge color="grey">
														+{template.tags.length - 6}
													</Badge>
												)}
											</SpaceBetween>
										) : null,
								},
								{
									id: "actions",
									content: (template) => (
										<SpaceBetween
											direction="horizontal"
											size="s"
											alignItems="center"
										>
											<Button
												variant="primary"
												onClick={() => {
													setServerId(HOST_SERVER);
													setConfirming(template);
												}}
											>
												Create
											</Button>
											<Button
												variant="icon"
												iconName={
													bookmarkIds.includes(template.id)
														? "star-filled"
														: "star"
												}
												ariaLabel={
													bookmarkIds.includes(template.id)
														? "Remove bookmark"
														: "Bookmark"
												}
												onClick={() =>
													void toggleBookmark({ templateId: template.id })
												}
											/>
											{template.links?.github && (
												<Link href={template.links.github} external>
													GitHub
												</Link>
											)}
											{template.links?.website && (
												<Link href={template.links.website} external>
													Website
												</Link>
											)}
											{template.links?.docs && (
												<Link href={template.links.docs} external>
													Docs
												</Link>
											)}
										</SpaceBetween>
									),
								},
							],
						}}
						empty={
							<Box textAlign="center" color="inherit" padding="l">
								<b>
									{bookmarksOnly
										? "No bookmarked templates"
										: "No templates found"}
								</b>
								{bookmarksOnly && (
									<Box variant="p" color="inherit">
										Star a template to add it to your bookmarks.
									</Box>
								)}
							</Box>
						}
					/>
				</SpaceBetween>
			</Modal>
			<Modal
				visible={!!confirming}
				onDismiss={() => setConfirming(null)}
				header={`Create ${confirming?.name ?? "template"}?`}
				footer={
					<ModalFooter
						onCancel={() => setConfirming(null)}
						primaryLabel="Create"
						onPrimary={() => void onConfirm()}
						loading={deploy.isPending}
					/>
				}
			>
				<SpaceBetween size="m">
					<Box variant="p">
						This creates a compose service from the {confirming?.name} template
						in this environment.
					</Box>
					{hasServers && (
						<FormField
							label="Server"
							description={
								showHost
									? "Without a choice, it runs on this server."
									: undefined
							}
						>
							<Select
								selectedOption={
									serverOptions.find((o) => o.value === serverId) ?? null
								}
								onChange={({ detail }) =>
									setServerId(detail.selectedOption.value ?? HOST_SERVER)
								}
								options={serverOptions}
								placeholder="Choose a server"
							/>
						</FormField>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};

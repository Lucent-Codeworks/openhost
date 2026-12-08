import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Link from "@cloudscape-design/components/link";
import Popover from "@cloudscape-design/components/popover";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { api } from "~/utils/api";
import type { LogLine } from "./utils";

interface Props {
	logs: LogLine[];
	context: "build" | "runtime";
}

const MAX_LOG_LINES = 200;

export function AnalyzeLogs({ logs, context }: Props) {
	const onFollow = useFollow();
	const [aiId, setAiId] = useState("");
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: providers } = api.ai.getEnabledProviders.useQuery(undefined, {
		enabled: !!permissions?.ai.read,
	});
	const { mutate, isPending, data, reset } = api.ai.analyzeLogs.useMutation({
		onError: (error) =>
			notify("error", { header: "Analysis failed", content: error.message }),
	});

	if (!permissions?.ai.read) return null;

	const analyze = () => {
		if (!aiId || logs.length === 0) return;
		const logsText = logs
			.slice(-MAX_LOG_LINES)
			.map((l) => l.message)
			.join("\n");
		mutate({ aiId, logs: logsText, context });
	};

	const options =
		providers?.map((p) => ({
			value: p.aiId,
			label: p.name,
			description: p.model,
		})) ?? [];

	const content =
		providers && providers.length === 0 ? (
			<SpaceBetween size="s">
				<Box>No AI providers are configured.</Box>
				<Link href="/dashboard/settings/ai" onFollow={onFollow}>
					Configure an AI provider
				</Link>
			</SpaceBetween>
		) : data?.analysis ? (
			<SpaceBetween size="s">
				<div className="prose prose-sm dark:prose-invert max-h-96 max-w-none overflow-y-auto wrap-break-word">
					<ReactMarkdown>{data.analysis}</ReactMarkdown>
				</div>
				<SpaceBetween direction="horizontal" size="xs">
					<Button
						iconName="refresh"
						loading={isPending}
						onClick={() => {
							reset();
							analyze();
						}}
					>
						Analyze again
					</Button>
					<CopyToClipboard
						variant="icon"
						textToCopy={data.analysis}
						copySuccessText="Copied the analysis"
						copyErrorText="Couldn't copy"
					/>
					<Button
						variant="link"
						onClick={() => {
							reset();
							setAiId("");
						}}
					>
						Change provider
					</Button>
				</SpaceBetween>
			</SpaceBetween>
		) : (
			<SpaceBetween size="s">
				<Select
					selectedOption={options.find((o) => o.value === aiId) ?? null}
					onChange={({ detail }) => setAiId(detail.selectedOption.value ?? "")}
					options={options}
					placeholder="Choose an AI provider"
					statusType={providers ? "finished" : "loading"}
					ariaLabel="AI provider"
				/>
				<Button
					variant="primary"
					iconName="gen-ai"
					loading={isPending}
					disabled={!aiId || logs.length === 0}
					onClick={analyze}
				>
					Analyze{" "}
					{logs.length > MAX_LOG_LINES ? `last ${MAX_LOG_LINES}` : logs.length}{" "}
					lines
				</Button>
			</SpaceBetween>
		);

	return (
		<Popover
			triggerType="custom"
			size="large"
			position="bottom"
			fixedWidth
			renderWithPortal
			header="Log analysis"
			content={content}
		>
			<Button iconName="gen-ai" disabled={logs.length === 0}>
				Analyze
			</Button>
		</Popover>
	);
}

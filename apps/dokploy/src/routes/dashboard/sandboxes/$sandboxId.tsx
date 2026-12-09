import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ExtendSandboxTimeout } from "~/components/dashboard/sandbox/extend-sandbox-timeout";
import { SandboxConsole } from "~/components/dashboard/sandbox/sandbox-console";
import { SandboxStatusBadge } from "~/components/dashboard/sandbox/sandbox-status-badge";
import { formatExpiresIn } from "~/components/dashboard/sandbox/show-sandboxes";
import { DialogAction } from "~/components/shared/dialog-action";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/sandboxes/$sandboxId")({
	loader: async ({ context, params }) => {
		const sandbox = await context.trpc.sandbox.one
			.fetch({ sandboxId: params.sandboxId })
			.catch(() => null);
		if (!sandbox) {
			throw redirect({ to: "/" });
		}
		return { name: sandbox.name };
	},
	head: ({ matches, loaderData }) =>
		pageTitle(matches, `Sandbox: ${loaderData?.name}`),
	component: SandboxPage,
});

function SandboxPage() {
	const { sandboxId } = Route.useParams();
	const navigate = useNavigate();
	const utils = api.useUtils();
	const [dialog, setDialog] = useState<"kill" | "delete" | null>(null);
	const { data, refetch } = api.sandbox.one.useQuery(
		{ sandboxId },
		{ refetchInterval: 10_000 },
	);
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { mutateAsync: kill, isPending: isKilling } =
		api.sandbox.kill.useMutation();
	const { mutateAsync: remove } = api.sandbox.remove.useMutation();
	const isRunning = data?.status === "running";
	const canManage = !!permissions?.sandbox.create;
	const when = (d?: Date | string | null) =>
		d ? new Date(d).toLocaleString() : "-";

	return (
		<SpaceBetween size="l">
			<Header
				variant="h1"
				description={<span className="font-mono">{data?.sandboxId}</span>}
				info={data && <SandboxStatusBadge status={data.status} />}
				actions={
					<SpaceBetween direction="horizontal" size="xs">
						{isRunning && canManage && (
							<ExtendSandboxTimeout
								sandboxId={sandboxId}
								currentTimeoutMs={data?.timeoutMs ?? 300_000}
							/>
						)}
						{isRunning && canManage && (
							<Button loading={isKilling} onClick={() => setDialog("kill")}>
								Kill
							</Button>
						)}
						{permissions?.sandbox.delete && (
							<Button onClick={() => setDialog("delete")}>Delete</Button>
						)}
					</SpaceBetween>
				}
			>
				{data?.name}
			</Header>
			<Container header={<Header variant="h2">Details</Header>}>
				<KeyValuePairs
					columns={4}
					items={[
						{ label: "Server", value: data?.server?.name ?? "This server" },
						{ label: "Image", value: data?.image },
						{ label: "Template", value: data?.template ?? "custom" },
						{ label: "CPU", value: `${data?.cpu ?? "-"} vCPU` },
						{ label: "Memory", value: `${data?.memoryMb ?? "-"} MB` },
						{ label: "PIDs limit", value: data?.pidsLimit },
						{ label: "Network", value: data?.networkMode },
						{ label: "Runtime", value: data?.runtime ?? "default" },
						{ label: "Workdir", value: data?.workdir },
						{ label: "User", value: data?.user ?? "image default" },
						{
							label: "Timeout",
							value: `${Math.round((data?.timeoutMs ?? 0) / 60_000)} min`,
						},
						{
							label: "Expires",
							value: data ? formatExpiresIn(data.expiresAt, data.status) : "-",
						},
						{ label: "Hard limit", value: when(data?.deadlineAt) },
						{ label: "Created", value: when(data?.createdAt) },
						{
							label: "Container",
							value: (
								<Box variant="code">
									{data?.containerId?.slice(0, 12) ?? "-"}
								</Box>
							),
						},
					]}
				/>
			</Container>
			{canManage && (
				<SandboxConsole
					sandboxId={sandboxId}
					enabled={isRunning}
					workdir={data?.workdir ?? "/"}
				/>
			)}
			<DialogAction
				open={dialog === "kill"}
				onOpenChange={(o) => setDialog(o ? "kill" : null)}
				title="Kill sandbox?"
				confirmLabel="Kill"
				description="The container is stopped and removed. Files inside it are lost."
				onClick={async () => {
					await kill({ sandboxId })
						.then(async () => {
							notify("success", { header: "Sandbox killed" });
							await refetch();
						})
						.catch(() =>
							notify("error", { header: "Couldn't kill the sandbox" }),
						);
				}}
			/>
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(o) => setDialog(o ? "delete" : null)}
				title="Delete sandbox?"
				confirmLabel="Delete"
				description="Removes the sandbox record, and its container if it's still running."
				onClick={async () => {
					await remove({ sandboxId })
						.then(async () => {
							notify("success", { header: "Sandbox deleted" });
							await utils.sandbox.list.invalidate();
							navigate({ to: "/dashboard/sandboxes" });
						})
						.catch(() =>
							notify("error", { header: "Couldn't delete the sandbox" }),
						);
				}}
			/>
		</SpaceBetween>
	);
}

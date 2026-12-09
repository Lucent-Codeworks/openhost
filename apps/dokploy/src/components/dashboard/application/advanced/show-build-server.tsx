import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

const NONE = { label: "None", value: "" };

export const ShowBuildServer = ({ applicationId }: Props) => {
	const onFollow = useFollow();
	const { data, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { data: buildServers = [] } = api.server.buildServers.useQuery();
	const { data: registries = [] } = api.registry.all.useQuery();
	const { mutateAsync, isPending } = api.application.update.useMutation();
	const [serverId, setServerId] = useState("");
	const [registryId, setRegistryId] = useState("");
	const [error, setError] = useState<string>();

	useEffect(() => {
		if (data) {
			setServerId(data.buildServerId || "");
			setRegistryId(data.buildRegistryId || "");
		}
	}, [data]);

	const serverOptions = [
		NONE,
		...buildServers.map((s) => ({
			label: s.name,
			value: s.serverId,
			description: s.ipAddress,
		})),
	];
	const registryOptions = [
		NONE,
		...registries.map((r) => ({ label: r.registryName, value: r.registryId })),
	];

	const onSave = async () => {
		if (!serverId !== !registryId) {
			setError("Choose both a build server and a registry, or neither.");
			return;
		}
		setError(undefined);
		await mutateAsync({
			applicationId,
			buildServerId: serverId || null,
			buildRegistryId: registryId || null,
		})
			.then(async () => {
				notify("success", { header: "Build server updated" });
				await refetch();
			})
			.catch(() =>
				notify("error", { header: "Error updating the build server" }),
			);
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Build on a dedicated server and push the image to a registry, so builds don't load the servers running your apps."
					actions={
						<Button variant="primary" loading={isPending} onClick={onSave}>
							Save
						</Button>
					}
				>
					Build server
				</Header>
			}
		>
			<SpaceBetween size="m">
				{registries.length === 0 && (
					<Alert type="warning">
						Build servers need a registry to push images to.{" "}
						<Link href="/dashboard/settings/registry" onFollow={onFollow}>
							Add a registry
						</Link>
						.
					</Alert>
				)}
				<ColumnLayout columns={2}>
					<FormField
						label="Build server"
						errorText={error}
						description="Runs the build for this application."
					>
						<Select
							selectedOption={
								serverOptions.find((o) => o.value === serverId) ?? NONE
							}
							options={serverOptions}
							onChange={({ detail }) => {
								const next = detail.selectedOption.value ?? "";
								setServerId(next);
								if (!next) setRegistryId("");
							}}
						/>
					</FormField>
					<FormField
						label="Registry"
						description="Stores the built image for the deployment server to pull."
					>
						<Select
							selectedOption={
								registryOptions.find((o) => o.value === registryId) ?? NONE
							}
							options={registryOptions}
							onChange={({ detail }) => {
								const next = detail.selectedOption.value ?? "";
								setRegistryId(next);
								if (!next) setServerId("");
							}}
						/>
					</FormField>
				</ColumnLayout>
				<Alert type="info">
					After the build finishes, the deployment server takes a few seconds to
					pull the image. That download isn't in the build logs; check the Logs
					tab to see the container start.
				</Alert>
			</SpaceBetween>
		</Container>
	);
};

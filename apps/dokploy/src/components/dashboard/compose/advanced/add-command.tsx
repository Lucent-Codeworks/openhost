import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

interface Props {
	composeId: string;
}

export const AddCommandCompose = ({ composeId }: Props) => {
	const { data } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);
	const { data: defaultCommand, refetch } =
		api.compose.getDefaultCommand.useQuery(
			{ composeId },
			{ enabled: !!composeId },
		);
	const utils = api.useUtils();
	const { mutateAsync, isPending } = api.compose.update.useMutation();
	const [command, setCommand] = useState("");
	const [pullImages, setPullImages] = useState(false);

	useEffect(() => {
		if (data) {
			setCommand(data.command || "");
			setPullImages(data.pullImages ?? false);
		}
	}, [data]);

	const onSave = async () => {
		await mutateAsync({ composeId, command, pullImages })
			.then(async () => {
				notify("success", { header: "Command updated" });
				refetch();
				await utils.compose.one.invalidate({ composeId });
			})
			.catch(() => notify("error", { header: "Error updating the command" }));
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Override the command used to deploy the compose file."
					actions={
						<Button variant="primary" loading={isPending} onClick={onSave}>
							Save
						</Button>
					}
				>
					Run command
				</Header>
			}
		>
			<SpaceBetween size="m">
				<Alert type="warning">
					A custom command can affect deployment stability, logs and monitoring.
					Test it thoroughly. The command starts with{" "}
					<Box variant="code">docker</Box>.
				</Alert>
				{data?.composeType === "docker-compose" && (
					<Toggle
						checked={pullImages}
						onChange={({ detail }) => setPullImages(detail.checked)}
						description={
							<>
								Adds <Box variant="code">--pull always</Box> to the default
								command so every deploy fetches the newest image for each tag.
								Has no effect when a custom command is set.
							</>
						}
					>
						Pull latest images on deploy
					</Toggle>
				)}
				<FormField
					label="Command"
					description={
						defaultCommand && (
							<>
								Default: <Box variant="code">{defaultCommand}</Box>
							</>
						)
					}
					stretch
				>
					<Input
						value={command}
						placeholder="Custom command"
						onChange={({ detail }) => setCommand(detail.value)}
					/>
				</FormField>
			</SpaceBetween>
		</Container>
	);
};

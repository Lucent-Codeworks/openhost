import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

export const AddCommand = ({ applicationId }: Props) => {
	const { data } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const utils = api.useUtils();
	const { mutateAsync, isPending } = api.application.update.useMutation();
	const [command, setCommand] = useState("");
	const [args, setArgs] = useState<string[]>([]);

	useEffect(() => {
		if (data) {
			setCommand(data.command || "");
			setArgs(data.args ?? []);
		}
	}, [data]);

	const onSave = async () => {
		await mutateAsync({
			applicationId,
			command,
			args: args.map((a) => a.trim()).filter(Boolean),
		})
			.then(async () => {
				notify("success", { header: "Command updated" });
				await utils.application.one.invalidate({ applicationId });
			})
			.catch(() => notify("error", { header: "Error updating the command" }));
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Override the container's command. Leave empty to use the image default."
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
				<FormField label="Command">
					<Input
						value={command}
						placeholder="/bin/sh"
						onChange={({ detail }) => setCommand(detail.value)}
					/>
				</FormField>
				<FormField label="Arguments">
					<AttributeEditor
						items={args}
						addButtonText="Add argument"
						removeButtonText="Remove"
						onAddButtonClick={() => setArgs([...args, ""])}
						onRemoveButtonClick={({ detail }) =>
							setArgs(args.filter((_, i) => i !== detail.itemIndex))
						}
						empty={<Box color="text-body-secondary">No arguments.</Box>}
						definition={[
							{
								control: (arg, index) => (
									<Input
										value={arg}
										placeholder={index === 0 ? "-c" : "echo Hello World"}
										onChange={({ detail }) =>
											setArgs(
												args.map((a, i) => (i === index ? detail.value : a)),
											)
										}
									/>
								),
							},
						]}
					/>
				</FormField>
			</SpaceBetween>
		</Container>
	);
};

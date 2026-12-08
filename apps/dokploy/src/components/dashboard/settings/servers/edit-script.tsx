import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCustom } from "~/components/kit/rhf";
import { AlertBlock } from "~/components/shared/alert-block";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	serverId: string;
}

const schema = z.object({
	command: z.string().min(1, { message: "Command is required" }),
});

type Schema = z.infer<typeof schema>;

export const EditScript = ({ serverId }: Props) => {
	const [visible, setVisible] = useState(false);
	const { data: server } = api.server.one.useQuery(
		{ serverId },
		{ enabled: !!serverId },
	);
	const { data: defaultCommand } = api.server.getDefaultCommand.useQuery(
		{ serverId },
		{ enabled: !!serverId },
	);
	const { mutateAsync, isPending } = api.server.update.useMutation();

	const form = useForm<Schema>({
		defaultValues: { command: "" },
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (server) form.reset({ command: server.command || defaultCommand });
	}, [server, defaultCommand, form]);

	const onSubmit = form.handleSubmit(async ({ command }) => {
		if (!server) return;
		try {
			await mutateAsync({ ...server, command, serverId });
			notify("success", { header: "Setup script saved" });
			setVisible(false);
		} catch {
			notify("error", { header: "Couldn't save the setup script" });
		}
	});

	return (
		<>
			<Button iconName="script" onClick={() => setVisible(true)}>
				Modify script
			</Button>
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="x-large"
				header="Modify setup script"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Save"
						onPrimary={onSubmit}
						loading={isPending}
						extra={
							<Button
								onClick={() => form.reset({ command: defaultCommand || "" })}
							>
								Reset to default
							</Button>
						}
					/>
				}
			>
				<SpaceBetween size="m">
					<AlertBlock type="warning">
						This script installs everything the server needs to run deployments.
						Only change it if you know what you are doing.
					</AlertBlock>
					<RhfCustom
						control={form.control}
						name="command"
						label="Command"
						stretch
						render={({ value, onChange }) => (
							<div className="max-h-[65vh] overflow-y-auto">
								<CodeEditor
									language="shell"
									wrapperClassName="font-mono"
									value={value}
									onChange={onChange}
									placeholder={'set -e\necho "Hello world"'}
								/>
							</div>
						)}
					/>
				</SpaceBetween>
			</Modal>
		</>
	);
};

import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { api } from "~/utils/api";

const schema = z.object({
	minutes: z.coerce
		.number()
		.int("Enter whole minutes")
		.min(1, "At least 1 minute")
		.max(1440, "At most 1440 minutes"),
});

interface Props {
	sandboxId: string;
	currentTimeoutMs: number;
}

export const ExtendSandboxTimeout = ({
	sandboxId,
	currentTimeoutMs,
}: Props) => {
	const utils = api.useUtils();
	const [open, setOpen] = useState(false);
	const { mutateAsync, isPending } = api.sandbox.setTimeout.useMutation();
	const form = useForm({
		defaultValues: {
			minutes: Math.max(1, Math.round(currentTimeoutMs / 60_000)),
		},
		resolver: zodResolver(schema),
	});

	const save = form.handleSubmit(async ({ minutes }) => {
		await mutateAsync({ sandboxId, timeoutMs: Math.round(minutes * 60_000) })
			.then(async () => {
				notify("success", { header: "Timeout updated" });
				await utils.sandbox.one.invalidate({ sandboxId });
				setOpen(false);
			})
			.catch(() => notify("error", { header: "Couldn't update the timeout" }));
	});

	return (
		<>
			<Button onClick={() => setOpen(true)}>Extend timeout</Button>
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				size="small"
				header={
					<Header description="The sandbox is killed this many minutes after its last activity.">
						Extend timeout
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel="Save"
						onPrimary={() => save()}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						save();
					}}
				>
					<RhfInput
						control={form.control}
						name="minutes"
						label="Timeout (minutes)"
						type="number"
					/>
				</form>
			</Modal>
		</>
	);
};

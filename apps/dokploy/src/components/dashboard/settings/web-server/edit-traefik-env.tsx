import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCustom } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { CodeEditor } from "~/components/shared/code-editor";
import { useHealthCheckAfterMutation } from "~/hooks/use-health-check-after-mutation";
import { api } from "~/utils/api";

const schema = z.object({
	env: z.string(),
});

type Schema = z.infer<typeof schema>;

interface Props {
	children?: ReactNode;
	serverId?: string;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const PLACEHOLDER = `TRAEFIK_CERTIFICATESRESOLVERS_LETSENCRYPT_ACME_EMAIL=test@localhost.com
TRAEFIK_CERTIFICATESRESOLVERS_LETSENCRYPT_STORAGE=/etc/dokploy/traefik/dynamic/acme.json
TRAEFIK_CERTIFICATESRESOLVERS_LETSENCRYPT_HTTP_CHALLENGE=true
TRAEFIK_CERTIFICATESRESOLVERS_LETSENCRYPT_HTTP_CHALLENGE_ENTRYPOINT=web`;

export const EditTraefikEnv = ({
	children,
	serverId,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	// Starts locked so an accidental keystroke can't restart Traefik.
	const [locked, setLocked] = useState(true);

	const { data } = api.settings.readTraefikEnv.useQuery(
		{ serverId },
		{ enabled: visible },
	);
	const { mutateAsync, isPending, error, isError } =
		api.settings.writeTraefikEnv.useMutation();
	const { execute, isExecuting } = useHealthCheckAfterMutation({
		initialDelay: 5000,
		successMessage: "Traefik environment updated",
	});

	const form = useForm<Schema>({
		defaultValues: { env: "" },
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (data !== undefined) form.reset({ env: data || "" });
	}, [form, data]);

	const busy = isPending || isExecuting;

	const onSubmit = form.handleSubmit(async ({ env }) => {
		try {
			await execute(() => mutateAsync({ env, serverId }));
			setLocked(true);
		} catch {
			notify("error", { header: "Couldn't update the Traefik environment" });
		}
	});

	useEffect(() => {
		if (!visible) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.code === "KeyS" && !busy && !locked) {
				e.preventDefault();
				onSubmit();
			}
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [visible, onSubmit, busy, locked]);

	return (
		<>
			{children && (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header="Traefik environment"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Update"
						onPrimary={onSubmit}
						loading={busy}
						disabled={locked}
						extra={
							<Button
								iconName={locked ? "lock-private" : "unlocked"}
								onClick={() => setLocked(!locked)}
							>
								{locked ? "Unlock" : "Lock"}
							</Button>
						}
					/>
				}
			>
				<SpaceBetween size="m">
					{isError && <AlertBlock type="error">{error?.message}</AlertBlock>}
					<RhfCustom
						control={form.control}
						name="env"
						label="Environment variables"
						description="Saving restarts Traefik with these variables."
						stretch
						render={({ value, onChange }) => (
							<CodeEditor
								language="properties"
								wrapperClassName="h-140 font-mono"
								placeholder={PLACEHOLDER}
								value={value}
								onChange={onChange}
								disabled={locked}
							/>
						)}
					/>
				</SpaceBetween>
			</Modal>
		</>
	);
};

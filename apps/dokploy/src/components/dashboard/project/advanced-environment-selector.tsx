import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import ButtonDropdown, {
	type ButtonDropdownProps,
} from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api, type RouterOutputs } from "~/utils/api";

type Environment = RouterOutputs["environment"]["byProjectId"][number];

const countServices = (env: Environment) =>
	env.applications.length +
	env.compose.length +
	env.libsql.length +
	env.mariadb.length +
	env.mongo.length +
	env.mysql.length +
	env.postgres.length +
	env.redis.length;

interface Props {
	projectId: string;
	currentEnvironmentId?: string;
}

/** Switches between a project's environments and manages the current one. */
export const AdvancedEnvironmentSelector = ({
	projectId,
	currentEnvironmentId,
}: Props) => {
	const navigate = useNavigate();
	const utils = api.useUtils();
	const { data: environments } = api.environment.byProjectId.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(
		null,
	);

	const current = environments?.find(
		(env) => env.environmentId === currentEnvironmentId,
	);

	const goTo = (environmentId: string) =>
		navigate({
			to: "/dashboard/project/$projectId/environment/$environmentId",
			params: { projectId, environmentId },
		});

	const manage: ButtonDropdownProps.Item[] = [
		...(permissions?.environment.create
			? [{ id: "create", text: "Create environment" }]
			: []),
		...(current && !current.isDefault
			? [{ id: "edit", text: `Edit ${current.name}` }]
			: []),
		...(current && !current.isDefault && permissions?.environment.delete
			? [{ id: "delete", text: `Delete ${current.name}` }]
			: []),
	];

	return (
		<>
			<ButtonDropdown
				items={[
					{
						text: "Switch to",
						items: (environments ?? []).map((env) => ({
							id: `env:${env.environmentId}`,
							text: env.name,
							secondaryText: `${countServices(env)} services`,
							itemType: "checkbox",
							checked: env.environmentId === currentEnvironmentId,
						})),
					},
					...(manage.length ? [{ text: "Manage", items: manage }] : []),
				]}
				onItemClick={({ detail }) => {
					if (detail.id.startsWith("env:")) {
						goTo(detail.id.slice(4));
						return;
					}
					setDialog(detail.id as "create" | "edit" | "delete");
				}}
			>
				{current?.name ?? "Environment"}
			</ButtonDropdown>
			<EnvironmentFormModal
				key={dialog === "edit" ? current?.environmentId : "create"}
				open={dialog === "create" || dialog === "edit"}
				onOpenChange={(open) => !open && setDialog(null)}
				projectId={projectId}
				environment={dialog === "edit" ? current : undefined}
				onCreated={goTo}
				invalidate={async () => {
					await utils.environment.byProjectId.invalidate({ projectId });
					await utils.project.all.invalidate();
				}}
			/>
			<DeleteEnvironmentModal
				open={dialog === "delete"}
				onOpenChange={(open) => !open && setDialog(null)}
				environment={current}
				onDeleted={async () => {
					await utils.environment.byProjectId.invalidate({ projectId });
					await utils.project.all.invalidate();
					const fallback = environments?.find(
						(env) => env.environmentId !== current?.environmentId,
					);
					if (fallback) goTo(fallback.environmentId);
					else navigate({ to: "/dashboard/projects" });
				}}
			/>
		</>
	);
};

const EnvironmentFormModal = ({
	open,
	onOpenChange,
	projectId,
	environment,
	onCreated,
	invalidate,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	projectId: string;
	environment?: Environment;
	onCreated: (environmentId: string) => void;
	invalidate: () => Promise<void>;
}) => {
	const [name, setName] = useState(environment?.name ?? "");
	const [description, setDescription] = useState(
		environment?.description ?? "",
	);
	const create = api.environment.create.useMutation();
	const update = api.environment.update.useMutation();
	const mutation = environment ? update : create;

	const close = () => {
		onOpenChange(false);
		if (!environment) {
			setName("");
			setDescription("");
		}
		mutation.reset();
	};

	const submit = async () => {
		const values = {
			name: name.trim(),
			description: description.trim() || undefined,
		};
		try {
			if (environment) {
				await update.mutateAsync({
					environmentId: environment.environmentId,
					...values,
				});
				notify("success", { header: `Environment ${values.name} saved` });
			} else {
				const created = await create.mutateAsync({ projectId, ...values });
				notify("success", { header: `Environment ${values.name} created` });
				onCreated(created.environmentId);
			}
			await invalidate();
			close();
		} catch {}
	};

	return (
		<Modal
			visible={open}
			onDismiss={close}
			header={environment ? "Edit environment" : "Create environment"}
			footer={
				<ModalFooter
					onCancel={close}
					primaryLabel={environment ? "Save" : "Create environment"}
					onPrimary={submit}
					disabled={!name.trim()}
					loading={mutation.isPending}
				/>
			}
		>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					submit();
				}}
			>
				<SpaceBetween size="l">
					{mutation.isError && (
						<Alert type="error" header="Couldn't save the environment">
							{mutation.error?.message}
						</Alert>
					)}
					<FormField label="Name">
						<Input
							value={name}
							onChange={({ detail }) => setName(detail.value)}
							placeholder="staging"
						/>
					</FormField>
					<FormField label="Description" constraintText="Optional">
						<Textarea
							value={description}
							onChange={({ detail }) => setDescription(detail.value)}
						/>
					</FormField>
				</SpaceBetween>
			</form>
		</Modal>
	);
};

const DeleteEnvironmentModal = ({
	open,
	onOpenChange,
	environment,
	onDeleted,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	environment?: Environment;
	onDeleted: () => Promise<void>;
}) => {
	const remove = api.environment.remove.useMutation();
	const services = environment ? countServices(environment) : 0;

	const close = () => {
		onOpenChange(false);
		remove.reset();
	};

	return (
		<Modal
			visible={open}
			onDismiss={close}
			header={`Delete ${environment?.name ?? "environment"}?`}
			footer={
				<ModalFooter
					onCancel={close}
					primaryLabel="Delete"
					disabled={!environment || services > 0}
					loading={remove.isPending}
					onPrimary={async () => {
						if (!environment) return;
						try {
							await remove.mutateAsync({
								environmentId: environment.environmentId,
							});
							notify("success", {
								header: `Environment ${environment.name} deleted`,
							});
							close();
							await onDeleted();
						} catch {}
					}}
				/>
			}
		>
			<SpaceBetween size="m">
				{remove.isError && (
					<Alert type="error" header="Couldn't delete the environment">
						{remove.error?.message}
					</Alert>
				)}
				{services > 0 ? (
					<Alert type="warning" header="Delete its services first">
						This environment still has {services}{" "}
						{services === 1 ? "service" : "services"}.
					</Alert>
				) : (
					<Box variant="p">This can't be undone.</Box>
				)}
			</SpaceBetween>
		</Modal>
	);
};

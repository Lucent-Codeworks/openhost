import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import type { ServiceType } from "@dokploy/server/db/schema";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCheckbox, RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const deleteComposeSchema = z.object({
	projectName: z.string().min(1, {
		message: "Compose name is required",
	}),
	deleteVolumes: z.boolean(),
});

type DeleteCompose = z.infer<typeof deleteComposeSchema>;

interface Props {
	id: string;
	type: ServiceType | "application";
	/** Replaces the default button, e.g. with a menu item. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const DeleteService = ({
	id,
	type,
	children,
	open,
	onOpenChange,
}: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDelete = permissions?.service.delete ?? false;
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const [error, setError] = useState<string | null>(null);
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
		if (next) {
			form.reset();
			setError(null);
		}
	};

	const queryMap = {
		postgres: () =>
			api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
		redis: () => api.redis.one.useQuery({ redisId: id }, { enabled: !!id }),
		mysql: () => api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
		mariadb: () =>
			api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
		libsql: () => api.libsql.one.useQuery({ libsqlId: id }, { enabled: !!id }),
		application: () =>
			api.application.one.useQuery({ applicationId: id }, { enabled: !!id }),
		mongo: () => api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
		compose: () =>
			api.compose.one.useQuery({ composeId: id }, { enabled: !!id }),
	};
	const { data } = queryMap[type]
		? queryMap[type]()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });

	const mutationMap = {
		postgres: () => api.postgres.remove.useMutation(),
		redis: () => api.redis.remove.useMutation(),
		mysql: () => api.mysql.remove.useMutation(),
		mariadb: () => api.mariadb.remove.useMutation(),
		libsql: () => api.libsql.remove.useMutation(),
		application: () => api.application.delete.useMutation(),
		mongo: () => api.mongo.remove.useMutation(),
		compose: () => api.compose.delete.useMutation(),
	};
	const { mutateAsync, isPending } = mutationMap[type]
		? mutationMap[type]()
		: api.mongo.remove.useMutation();
	const navigate = useNavigate();
	const form = useForm<DeleteCompose>({
		defaultValues: {
			projectName: "",
			deleteVolumes: false,
		},
		resolver: zodResolver(deleteComposeSchema),
	});

	const expectedName = `${data?.name}/${data?.appName}`;

	const onSubmit = async (formData: DeleteCompose) => {
		if (formData.projectName === expectedName) {
			const { deleteVolumes } = formData;
			await mutateAsync({
				mongoId: id || "",
				postgresId: id || "",
				redisId: id || "",
				mysqlId: id || "",
				mariadbId: id || "",
				libsqlId: id || "",
				applicationId: id || "",
				composeId: id || "",
				deleteVolumes,
			})
				.then((result) => {
					navigate({
						to: "/dashboard/project/$projectId/environment/$environmentId",
						params: {
							projectId: result?.environment?.projectId ?? "",
							environmentId: result?.environment?.environmentId ?? "",
						},
					});
					notify("success", {
						header: `Deleted ${data?.name}`,
						keepOnNavigate: true,
					});
					setIsOpen(false);
				})
				.catch((e: unknown) => {
					setError(
						e instanceof Error ? e.message : "Couldn't delete the service",
					);
				});
		} else {
			form.setError("projectName", {
				message: `Type "${expectedName}" exactly`,
			});
		}
	};

	const isDisabled =
		(data &&
			"applicationStatus" in data &&
			data?.applicationStatus === "running") ||
		(data && "composeStatus" in data && data?.composeStatus === "running");

	if (!canDelete) return null;

	const submit = form.handleSubmit(onSubmit);
	const showTrigger = children !== undefined || open === undefined;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ?? <Button loading={isPending}>Delete</Button>}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Delete service"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Delete"
						onPrimary={() => void submit()}
						loading={isPending}
						disabled={!!isDisabled}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
				>
					<SpaceBetween size="l">
						{error && (
							<Alert type="error" header="Couldn't delete the service">
								{error}
							</Alert>
						)}
						{isDisabled && (
							<Alert type="warning">
								You can't delete the service while it's deploying. Wait for the
								build to finish, then try again.
							</Alert>
						)}
						<Box variant="p">
							Permanently delete <b>{data?.name}</b>? You can't undo this
							action.
						</Box>
						<RhfInput
							control={form.control}
							name="projectName"
							label={
								<span>
									To confirm, type{" "}
									<CopyToClipboard
										variant="inline"
										textToCopy={expectedName}
										copySuccessText="Copied"
										copyErrorText="Couldn't copy"
									/>
								</span>
							}
							placeholder={expectedName}
						/>
						{type === "compose" && (
							<RhfCheckbox
								control={form.control}
								name="deleteVolumes"
								label="Delete volumes associated with this compose service"
							/>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};

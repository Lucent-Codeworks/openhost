import { notify } from "~/components/console/notify";
import { VariablesModal } from "~/components/shared/variables-modal";
import { api } from "~/utils/api";

interface Props {
	projectId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const ProjectEnvironment = ({
	projectId,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const update = api.project.update.useMutation();

	if (!permissions?.projectEnvVars.read) return null;

	return (
		<VariablesModal
			open={open}
			onOpenChange={onOpenChange}
			title="Project variables"
			description="Shared with every service in every environment of this project."
			hint={
				<>
					Reference them from a service as{" "}
					<code>API_URL=${"{{project.API_URL}}"}</code>, and vault secrets as{" "}
					<code>DB_URL=${"{{vault.<provider>.<secret>}}"}</code>.
				</>
			}
			value={data?.env ?? ""}
			canWrite={!!permissions.projectEnvVars.write}
			projectId={projectId}
			saving={update.isPending}
			error={update.error?.message}
			onSave={async (env) => {
				const saved = await update
					.mutateAsync({ env, projectId })
					.then(() => true)
					.catch(() => false);
				if (!saved) return;
				notify("success", { header: "Project variables saved" });
				await utils.project.all.invalidate();
				await utils.project.one.invalidate({ projectId });
			}}
		/>
	);
};

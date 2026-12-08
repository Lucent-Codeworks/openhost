import { notify } from "~/components/console/notify";
import { VariablesModal } from "~/components/shared/variables-modal";
import { api } from "~/utils/api";

interface Props {
	environmentId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const EnvironmentVariables = ({
	environmentId,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data } = api.environment.one.useQuery(
		{ environmentId },
		{ enabled: !!environmentId },
	);
	const update = api.environment.update.useMutation();

	if (!permissions?.environmentEnvVars.read) return null;

	return (
		<VariablesModal
			open={open}
			onOpenChange={onOpenChange}
			title="Environment variables"
			description="Shared with every service in this environment."
			hint={
				<>
					Reference them from a service as{" "}
					<code>API_URL=${"{{environment.API_URL}}"}</code>, and vault secrets
					as <code>DB_URL=${"{{vault.<provider>.<secret>}}"}</code>.
				</>
			}
			value={data?.env ?? ""}
			canWrite={!!permissions.environmentEnvVars.write}
			projectId={data?.projectId}
			environmentId={environmentId}
			saving={update.isPending}
			error={update.error?.message}
			onSave={async (env) => {
				const saved = await update
					.mutateAsync({ env, environmentId })
					.then(() => true)
					.catch(() => false);
				if (!saved) return;
				notify("success", { header: "Environment variables saved" });
				await utils.environment.one.invalidate({ environmentId });
			}}
		/>
	);
};

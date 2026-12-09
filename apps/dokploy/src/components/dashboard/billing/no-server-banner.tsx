import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import { useNavigate } from "@tanstack/react-router";
import { api } from "~/utils/api";

export const NoServerBanner = () => {
	const navigate = useNavigate();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canCreateServers = !!permissions?.server.create;
	const { data: status } = api.project.onboardingStatus.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery(undefined, {
		enabled: canCreateServers,
	});

	if (
		!canCreateServers ||
		!status ||
		status.requiresPlan ||
		servers?.length !== 0
	) {
		return null;
	}

	return (
		<Alert
			type="info"
			action={
				<Button
					onClick={() =>
						navigate({ to: "/dashboard/home", search: { onboarding: "path" } })
					}
				>
					Add a server
				</Button>
			}
		>
			Connect a server to start deploying your apps.
		</Alert>
	);
};

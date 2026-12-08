import { api } from "~/utils/api";

/** The git source forms are shared by applications and compose services. */
export type SourceTarget = { applicationId: string } | { composeId: string };

export const useSourceTarget = (target: SourceTarget) => {
	const applicationId = "applicationId" in target ? target.applicationId : "";
	const composeId = "composeId" in target ? target.composeId : "";
	const application = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const compose = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);
	const updateCompose = api.compose.update.useMutation();

	return {
		applicationId,
		composeId,
		application: applicationId ? application.data : undefined,
		compose: composeId ? compose.data : undefined,
		service: composeId ? compose.data : application.data,
		refetch: composeId ? compose.refetch : application.refetch,
		updateCompose,
		pathField: composeId
			? { label: "Compose path", placeholder: "./docker-compose.yml" }
			: { label: "Build path", placeholder: "/" },
	};
};

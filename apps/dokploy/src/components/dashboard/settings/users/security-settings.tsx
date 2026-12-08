import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Toggle from "@cloudscape-design/components/toggle";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

export const SecuritySettings = () => {
	const { data: organization, refetch } = api.organization.active.useQuery();
	const { mutateAsync, isPending } =
		api.organization.updateSensitiveActionVerification.useMutation();

	const handleToggle = async (enabled: boolean) => {
		try {
			await mutateAsync({ enabled });
			await refetch();
			notify("success", {
				header: enabled
					? "Turned on identity verification"
					: "Turned off identity verification",
			});
		} catch (error) {
			notify("error", {
				header: "Couldn't update identity verification",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Security settings for this organization."
				>
					Security
				</Header>
			}
		>
			<FormField description="Members must confirm their identity (password, passkey or signing in again) before deleting resources or changing access. Verification lasts 5 minutes. API keys aren't affected.">
				<Toggle
					checked={!!organization?.requireSensitiveActionVerification}
					onChange={({ detail }) => void handleToggle(detail.checked)}
					disabled={isPending || !organization}
				>
					Require identity verification for sensitive actions
				</Toggle>
			</FormField>
		</Container>
	);
};

import Container from "@cloudscape-design/components/container";
import Tabs from "@cloudscape-design/components/tabs";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ShowDeploymentsTable } from "~/components/dashboard/deployments/show-deployments-table";
import { ShowQueueTable } from "~/components/dashboard/deployments/show-queue-table";

const DEFAULT_SUBTAB = "deployments";

export const ShowOverviewDeployments = () => {
	const navigate = useNavigate();
	const search = useSearch({ strict: false });
	const subtab = search.subtab === "queue" ? "queue" : DEFAULT_SUBTAB;

	return (
		<Container disableContentPaddings>
			<Tabs
				activeTabId={subtab}
				onChange={({ detail }) =>
					navigate({
						to: ".",
						search: (prev) => ({
							...prev,
							subtab:
								detail.activeTabId === DEFAULT_SUBTAB
									? undefined
									: detail.activeTabId,
						}),
						replace: true,
					})
				}
				tabs={[
					{
						id: "deployments",
						label: "Deployments",
						content: <ShowDeploymentsTable />,
					},
					{ id: "queue", label: "Queue", content: <ShowQueueTable /> },
				]}
			/>
		</Container>
	);
};

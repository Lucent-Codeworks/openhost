import { api } from "~/utils/api";
import { JoinNodeSteps } from "../join-node-steps";

export const AddManager = ({ serverId }: { serverId?: string }) => {
	const { data, isPending, error } = api.cluster.addManager.useQuery({
		serverId,
	});
	return (
		<JoinNodeSteps
			role="manager"
			data={data}
			isPending={isPending}
			error={error}
		/>
	);
};

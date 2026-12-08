import { api } from "~/utils/api";
import { JoinNodeSteps } from "../join-node-steps";

export const AddWorker = ({ serverId }: { serverId?: string }) => {
	const { data, isPending, error } = api.cluster.addWorker.useQuery({
		serverId,
	});
	return (
		<JoinNodeSteps
			role="worker"
			data={data}
			isPending={isPending}
			error={error}
		/>
	);
};

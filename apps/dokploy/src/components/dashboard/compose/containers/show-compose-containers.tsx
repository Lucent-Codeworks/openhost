import { Loader2, RefreshCw } from "lucide-react";
import { ContainerActionsMenu } from "~/components/dashboard/docker/container-actions-menu";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { api } from "~/utils/api";

interface Props {
	appName: string;
	serverId?: string;
	appType: "stack" | "docker-compose";
	serviceId?: string;
}

export const ShowComposeContainers = ({
	appName,
	appType,
	serverId,
	serviceId,
}: Props) => {
	const { data, isPending, refetch } =
		api.docker.getContainersByAppNameMatch.useQuery(
			{
				appName,
				appType,
				serverId,
			},
			{
				enabled: !!appName,
			},
		);

	return (
		<Card className="bg-background">
			<CardHeader className="flex flex-row items-center justify-between">
				<div>
					<CardTitle className="text-xl">Containers</CardTitle>
					<CardDescription>
						Inspect each container in this compose and run basic lifecycle
						actions.
					</CardDescription>
				</div>
				<Button
					variant="outline"
					size="icon"
					onClick={() => refetch()}
					disabled={isPending}
				>
					<RefreshCw className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`} />
				</Button>
			</CardHeader>
			<CardContent>
				{isPending ? (
					<div className="flex items-center justify-center h-[20vh]">
						<Loader2 className="animate-spin h-6 w-6 text-muted-foreground" />
					</div>
				) : !data || data.length === 0 ? (
					<div className="flex items-center justify-center h-[20vh]">
						<span className="text-muted-foreground">
							No containers found. Deploy the compose to see containers here.
						</span>
					</div>
				) : (
					<div className="rounded-md border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Name</TableHead>
									<TableHead>State</TableHead>
									<TableHead>Status</TableHead>
									{appType === "stack" && <TableHead>Node</TableHead>}
									<TableHead>Container ID</TableHead>
									<TableHead className="text-right" />
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.map((container) => (
									<ContainerRow
										key={container.name}
										container={container}
										appType={appType}
										serverId={serverId}
										serviceId={serviceId}
										onActionComplete={() => refetch()}
									/>
								))}
							</TableBody>
						</Table>
					</div>
				)}
			</CardContent>
		</Card>
	);
};

interface ContainerRowProps {
	container: {
		containerId: string;
		name: string;
		state: string;
		status: string;
		node?: string;
	};
	appType: "stack" | "docker-compose";
	serverId?: string;
	serviceId?: string;
	onActionComplete: () => void;
}

const ContainerRow = ({
	container,
	appType,
	serverId,
	serviceId,
	onActionComplete,
}: ContainerRowProps) => {
	return (
		<TableRow>
			<TableCell className="font-medium">{container.name}</TableCell>
			<TableCell>
				<Badge
					variant={
						container.state === "running"
							? "default"
							: [
										"exited",
										"pending",
										"preparing",
										"starting",
										"ready",
									].includes(container.state)
								? "secondary"
								: "destructive"
					}
				>
					{container.state}
				</Badge>
			</TableCell>
			<TableCell>{container.status}</TableCell>
			{appType === "stack" && <TableCell>{container.node || "-"}</TableCell>}
			<TableCell className="font-mono text-sm text-muted-foreground">
				{container.containerId || "-"}
			</TableCell>
			<TableCell className="text-right">
				<ContainerActionsMenu
					container={container}
					serverId={serverId}
					serviceId={serviceId}
					onActionComplete={onActionComplete}
				/>
			</TableCell>
		</TableRow>
	);
};

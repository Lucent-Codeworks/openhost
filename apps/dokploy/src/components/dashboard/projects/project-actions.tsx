import { AlertTriangle, TrashIcon } from "lucide-react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { DropdownMenuItem } from "~/components/ui/dropdown-menu";
import { api, type RouterOutputs } from "~/utils/api";
import { ExportProject } from "../project/export-import/export-project";
import { HandleProject } from "./handle-project";
import { ProjectEnvironment } from "./project-environment";

export type ProjectListItem = RouterOutputs["project"]["all"][number];

export const countProjectServices = (project: ProjectListItem) =>
	project.environments.reduce(
		(total, env) =>
			total +
			env.applications.length +
			env.compose.length +
			env.libsql.length +
			env.mariadb.length +
			env.mongo.length +
			env.mysql.length +
			env.postgres.length +
			env.redis.length,
		0,
	);

export const ProjectActionItems = ({
	project,
}: {
	project: ProjectListItem;
}) => {
	const utils = api.useUtils();
	const { data: auth } = api.user.get.useQuery();
	const canTransfer = auth?.role === "owner" || auth?.role === "admin";
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { mutateAsync } = api.project.remove.useMutation();
	const emptyServices = countProjectServices(project) === 0;

	return (
		<>
			<div onClick={(e) => e.stopPropagation()}>
				<ProjectEnvironment projectId={project.projectId} />
			</div>
			<div onClick={(e) => e.stopPropagation()}>
				<HandleProject projectId={project.projectId} />
			</div>
			<div onClick={(e) => e.stopPropagation()}>
				{canTransfer && (
					<ExportProject
						projectId={project.projectId}
						environments={project.environments}
					/>
				)}
			</div>

			<div onClick={(e) => e.stopPropagation()}>
				{permissions?.project.delete && (
					<AlertDialog>
						<AlertDialogTrigger className="w-full">
							<DropdownMenuItem
								className="w-full cursor-pointer  space-x-3"
								onSelect={(e) => e.preventDefault()}
							>
								<TrashIcon className="size-4" />
								<span>Delete</span>
							</DropdownMenuItem>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>
									Are you sure to delete this project?
								</AlertDialogTitle>
								{!emptyServices ? (
									<div className="flex flex-row gap-4 rounded-lg bg-yellow-50 p-2 dark:bg-yellow-950">
										<AlertTriangle className="text-yellow-600 dark:text-yellow-400" />
										<span className="text-sm text-yellow-600 dark:text-yellow-400">
											You have active services, please delete them first
										</span>
									</div>
								) : (
									<AlertDialogDescription>
										This action cannot be undone
									</AlertDialogDescription>
								)}
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Cancel</AlertDialogCancel>
								<AlertDialogAction
									disabled={!emptyServices}
									onClick={async () => {
										await mutateAsync({
											projectId: project.projectId,
										})
											.then(() => {
												toast.success("Project deleted successfully");
											})
											.catch(() => {
												toast.error("Error deleting this project");
											})
											.finally(() => {
												utils.project.all.invalidate();
											});
									}}
								>
									Delete
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				)}
			</div>
		</>
	);
};

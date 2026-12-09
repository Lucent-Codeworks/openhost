import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfInput, RhfTextarea } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { ScreenHeading } from "../cloud/screen-heading";

const schema = z.object({
	name: z.string().min(1, "Name is required"),
	description: z.string().optional(),
});
type Schema = z.infer<typeof schema>;

interface Props {
	onNext: (project: { projectId: string; environmentId: string }) => void;
	/** Uses a plain heading, for callers such as the post-checkout welcome modal. */
	plainTitle?: boolean;
}

export const ProjectStep = ({ onNext, plainTitle }: Props) => {
	const { mutateAsync, isPending, error } = api.project.create.useMutation();
	const utils = api.useUtils();

	const form = useForm<Schema>({
		defaultValues: { name: "My first project", description: "" },
		resolver: zodResolver(schema),
	});

	const onSubmit = async (data: Schema) => {
		try {
			const result = await mutateAsync(data);
			await utils.project.all.invalidate();
			notify("success", { header: `Project ${data.name} created` });
			onNext({
				projectId: result.project.projectId,
				environmentId: result.environment?.environmentId ?? "",
			});
		} catch {}
	};

	const description =
		"Projects group your apps, databases, and environments together.";

	return (
		<SpaceBetween size="xl">
			{plainTitle ? (
				<Header variant="h2" description={description}>
					Create your first project
				</Header>
			) : (
				<ScreenHeading eyebrow="Workspace" title="Create your first project.">
					{description}
				</ScreenHeading>
			)}
			<form onSubmit={form.handleSubmit(onSubmit)}>
				<Box>
					<SpaceBetween size="l">
						{error && (
							<Alert type="error" header="Couldn't create the project">
								{error.message}
							</Alert>
						)}
						<RhfInput control={form.control} name="name" label="Name" />
						<RhfTextarea
							control={form.control}
							name="description"
							label="Description"
							optional
							placeholder="What is this project for?"
							rows={3}
						/>
						<Button variant="primary" loading={isPending}>
							Create project
						</Button>
					</SpaceBetween>
				</Box>
			</form>
		</SpaceBetween>
	);
};

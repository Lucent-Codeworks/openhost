import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfInput } from "~/components/kit/rhf";
import { api } from "~/utils/api";

const schema = z.object({
	dockerImage: z.string().min(1, { message: "Docker image is required" }),
	username: z.string().optional(),
	password: z.string().optional(),
	registryURL: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
	applicationId: string;
}

export const SaveDockerProvider = ({ applicationId }: Props) => {
	const { data, refetch } = api.application.one.useQuery({ applicationId });
	const { mutateAsync, isPending } =
		api.application.saveDockerProvider.useMutation();
	const form = useForm<FormValues>({
		defaultValues: {
			dockerImage: "",
			password: "",
			username: "",
			registryURL: "",
		},
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (data)
			form.reset({
				dockerImage: data.dockerImage || "",
				password: data.password || "",
				username: data.username || "",
				registryURL: data.registryUrl || "",
			});
	}, [data?.applicationId]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({
			applicationId,
			dockerImage: values.dockerImage,
			password: values.password || null,
			username: values.username || null,
			registryUrl: values.registryURL || null,
		})
			.then(async () => {
				notify("success", { header: "Docker image saved" });
				await refetch();
			})
			.catch(() => {
				notify("error", { header: "Error saving the Docker image" });
			});
	});

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				onSubmit();
			}}
		>
			<SpaceBetween size="m">
				<ColumnLayout columns={2}>
					<RhfInput
						control={form.control}
						name="dockerImage"
						label="Docker image"
						description="Include the registry unless it's a Docker Hub image."
						placeholder="registry.example.com/app:latest"
					/>
					<RhfInput
						control={form.control}
						name="registryURL"
						label="Registry URL"
						description="Only used to log in. It isn't added to the image URL."
						placeholder="registry.example.com"
						optional
					/>
					<RhfInput
						control={form.control}
						name="username"
						label="Username"
						optional
					/>
					<RhfInput
						control={form.control}
						name="password"
						label="Password"
						type="password"
						optional
					/>
				</ColumnLayout>
				<Box float="right">
					<Button variant="primary" loading={isPending} formAction="submit">
						Save
					</Button>
				</Box>
			</SpaceBetween>
		</form>
	);
};

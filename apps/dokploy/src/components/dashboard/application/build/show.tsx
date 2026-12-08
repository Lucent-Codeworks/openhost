import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfCheckbox, RhfInput } from "~/components/kit/rhf";
import { api } from "~/utils/api";

// Railpack versions from https://github.com/railwayapp/railpack/releases
export const RAILPACK_VERSIONS = [
	"0.39.0",
	"0.38.0",
	"0.37.1",
	"0.37.0",
	"0.36.4",
	"0.36.3",
	"0.36.2",
	"0.36.1",
	"0.36.0",
	"0.35.0",
	"0.34.0",
	"0.33.0",
	"0.32.0",
	"0.31.2",
	"0.31.1",
	"0.31.0",
	"0.30.1",
	"0.30.0",
	"0.29.0",
	"0.28.0",
	"0.27.2",
	"0.27.1",
	"0.27.0",
	"0.26.1",
	"0.26.0",
	"0.25.0",
	"0.24.0",
	"0.23.0",
	"0.22.2",
	"0.22.1",
	"0.22.0",
	"0.21.0",
	"0.20.0",
	"0.19.0",
	"0.18.0",
	"0.17.2",
	"0.17.1",
	"0.17.0",
	"0.16.0",
	"0.15.4",
	"0.15.3",
	"0.15.2",
	"0.15.1",
	"0.15.0",
	"0.14.0",
	"0.13.0",
	"0.12.0",
	"0.11.0",
	"0.10.0",
	"0.9.2",
	"0.9.1",
	"0.9.0",
	"0.8.0",
	"0.7.2",
	"0.7.1",
	"0.7.0",
	"0.6.1",
	"0.6.0",
	"0.5.1",
	"0.5.0",
	"0.4.0",
	"0.3.0",
	"0.2.3",
	"0.2.2",
	"0.2.1",
	"0.2.0",
	"0.1.2",
	"0.1.1",
	"0.1.0",
] as const;

export enum BuildType {
	dockerfile = "dockerfile",
	heroku_buildpacks = "heroku_buildpacks",
	paketo_buildpacks = "paketo_buildpacks",
	nixpacks = "nixpacks",
	static = "static",
	railpack = "railpack",
}

const buildTypeDisplayMap: Record<BuildType, string> = {
	[BuildType.dockerfile]: "Dockerfile",
	[BuildType.railpack]: "Railpack",
	[BuildType.nixpacks]: "Nixpacks",
	[BuildType.heroku_buildpacks]: "Heroku buildpacks",
	[BuildType.paketo_buildpacks]: "Paketo buildpacks",
	[BuildType.static]: "Static",
};

const mySchema = z.discriminatedUnion("buildType", [
	z.object({
		buildType: z.literal(BuildType.dockerfile),
		dockerfile: z.string().nullable().default(""),
		dockerContextPath: z.string().nullable().default(""),
		dockerBuildStage: z.string().nullable().default(""),
	}),
	z.object({
		buildType: z.literal(BuildType.heroku_buildpacks),
		herokuVersion: z.string().nullable().default(""),
	}),
	z.object({
		buildType: z.literal(BuildType.paketo_buildpacks),
	}),
	z.object({
		buildType: z.literal(BuildType.nixpacks),
		publishDirectory: z.string().optional(),
		isStaticSpa: z.boolean().default(false),
	}),
	z.object({
		buildType: z.literal(BuildType.railpack),
		railpackVersion: z.string().nullable().default("0.15.4"),
	}),
	z.object({
		buildType: z.literal(BuildType.static),
		isStaticSpa: z.boolean().default(false),
	}),
]);

type AddTemplate = z.infer<typeof mySchema>;

interface Props {
	applicationId: string;
}

interface ApplicationData {
	buildType: BuildType;
	dockerfile?: string | null;
	dockerContextPath?: string | null;
	dockerBuildStage?: string | null;
	herokuVersion?: string | null;
	publishDirectory?: string | null;
	isStaticSpa?: boolean | null;
	railpackVersion?: string | null | undefined;
}

function isValidBuildType(value: string): value is BuildType {
	return Object.values(BuildType).includes(value as BuildType);
}

const resetData = (data: ApplicationData): AddTemplate => {
	switch (data.buildType) {
		case BuildType.dockerfile:
			return {
				buildType: BuildType.dockerfile,
				dockerfile: data.dockerfile || "",
				dockerContextPath: data.dockerContextPath || "",
				dockerBuildStage: data.dockerBuildStage || "",
			};
		case BuildType.heroku_buildpacks:
			return {
				buildType: BuildType.heroku_buildpacks,
				herokuVersion: data.herokuVersion || "",
			};
		case BuildType.nixpacks:
			return {
				buildType: BuildType.nixpacks,
				publishDirectory: data.publishDirectory || undefined,
				isStaticSpa: data.isStaticSpa ?? false,
			};
		case BuildType.paketo_buildpacks:
			return {
				buildType: BuildType.paketo_buildpacks,
			};
		case BuildType.static:
			return {
				buildType: BuildType.static,
				isStaticSpa: data.isStaticSpa ?? false,
			};
		case BuildType.railpack:
			return {
				buildType: BuildType.railpack,
				railpackVersion: data.railpackVersion || null,
			};
		default: {
			const buildType = data.buildType as BuildType;
			return {
				buildType,
			} as AddTemplate;
		}
	}
};

const MANUAL = "manual";
const DEFAULT_RAILPACK = "0.15.4";

const railpackOptions = [
	{ value: MANUAL, label: "Manual (custom version)" },
	...RAILPACK_VERSIONS.map((version) => ({
		value: version,
		label: `v${version}`,
		tags: version === DEFAULT_RAILPACK ? ["Latest"] : undefined,
	})),
];

const buildTypeItems = Object.entries(buildTypeDisplayMap).map(
	([value, label]) => ({
		value,
		label:
			value === BuildType.railpack ? (
				<span>
					{label} <Badge color="blue">New</Badge>
				</span>
			) : (
				label
			),
	}),
);

export const ShowBuildChooseForm = ({ applicationId }: Props) => {
	const { mutateAsync, isPending } =
		api.application.saveBuildType.useMutation();
	const { data, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);

	const form = useForm({
		defaultValues: {
			buildType: BuildType.nixpacks,
		},
		resolver: zodResolver(mySchema),
	});

	const buildType = form.watch("buildType");
	const publishDirectory = form.watch("publishDirectory");
	const [isManualRailpackVersion, setIsManualRailpackVersion] = useState(false);

	useEffect(() => {
		if (data) {
			const typedData: ApplicationData = {
				...data,
				buildType: isValidBuildType(data.buildType)
					? (data.buildType as BuildType)
					: BuildType.nixpacks,
			};

			form.reset(resetData(typedData));

			if (
				data.railpackVersion &&
				!(RAILPACK_VERSIONS as readonly string[]).includes(data.railpackVersion)
			) {
				setIsManualRailpackVersion(true);
			}
		}
	}, [data, form]);

	// Docker-image sources aren't built, so there's nothing to choose.
	if (data?.sourceType === "docker") {
		return null;
	}

	const onSubmit = async (data: AddTemplate) => {
		await mutateAsync({
			applicationId,
			buildType: data.buildType,
			publishDirectory:
				data.buildType === BuildType.nixpacks ? data.publishDirectory : null,
			dockerfile:
				data.buildType === BuildType.dockerfile ? data.dockerfile : null,
			dockerContextPath:
				data.buildType === BuildType.dockerfile ? data.dockerContextPath : null,
			dockerBuildStage:
				data.buildType === BuildType.dockerfile ? data.dockerBuildStage : null,
			herokuVersion:
				data.buildType === BuildType.heroku_buildpacks
					? data.herokuVersion
					: null,
			isStaticSpa:
				data.buildType === BuildType.static ||
				data.buildType === BuildType.nixpacks
					? data.isStaticSpa
					: null,
			railpackVersion:
				data.buildType === BuildType.railpack
					? data.railpackVersion || DEFAULT_RAILPACK
					: null,
		})
			.then(async () => {
				notify("success", { header: "Build type saved" });
				await refetch();
			})
			.catch(() => {
				notify("error", { header: "Couldn't save the build type" });
			});
	};

	const submit = form.handleSubmit(onSubmit);

	return (
		<Container
			header={
				<Header variant="h2" description="Choose how your code is built.">
					Build type
				</Header>
			}
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void submit();
				}}
			>
				<Form
					actions={
						<Button
							variant="primary"
							loading={isPending}
							onClick={() => void submit()}
						>
							Save
						</Button>
					}
				>
					<SpaceBetween size="l">
						<Alert type="info">
							Builders can use a lot of memory and CPU (we recommend 4 GB of RAM
							and 2 CPU cores or more). They suit development and prototyping
							when you have resources to spare; for production, read the{" "}
							<Link
								href="https://docs.dokploy.com/docs/core/applications/going-production"
								external
							>
								production guide
							</Link>
							.
						</Alert>
						<Controller
							control={form.control}
							name="buildType"
							render={({ field, fieldState }) => (
								<FormField
									label="Build type"
									errorText={fieldState.error?.message}
								>
									<RadioGroup
										value={field.value}
										onChange={({ detail }) => field.onChange(detail.value)}
										items={buildTypeItems}
									/>
								</FormField>
							)}
						/>
						{buildType === BuildType.heroku_buildpacks && (
							<RhfInput
								control={form.control}
								name="herokuVersion"
								label="Heroku version"
								optional
								placeholder="24"
								constraintText="Defaults to 24."
							/>
						)}
						{buildType === BuildType.dockerfile && (
							<>
								<RhfInput
									control={form.control}
									name="dockerfile"
									label="Dockerfile"
									description={
										<>
											Path relative to the build path. If empty,{" "}
											<Box variant="code">Dockerfile</Box> is used.
										</>
									}
									placeholder="Dockerfile"
								/>
								<RhfInput
									control={form.control}
									name="dockerContextPath"
									label="Docker context path"
									description={
										<>
											If empty, the Dockerfile's folder is used. Use{" "}
											<Box variant="code">.</Box> for the repository root.
										</>
									}
									placeholder="."
								/>
								<RhfInput
									control={form.control}
									name="dockerBuildStage"
									label="Docker build stage"
									description="Targets a specific stage of a multi-stage Dockerfile. If empty, Docker builds the last stage."
									placeholder="production"
								/>
							</>
						)}
						{buildType === BuildType.nixpacks && (
							<RhfInput
								control={form.control}
								name="publishDirectory"
								label="Publish directory"
								description="Serves a single directory with NGINX after the build. Use it when the build output is a static site."
								placeholder="dist"
							/>
						)}
						{((buildType === BuildType.nixpacks && publishDirectory) ||
							buildType === BuildType.static) && (
							<RhfCheckbox
								control={form.control}
								name="isStaticSpa"
								label="Single-page application (SPA)"
							/>
						)}
						{buildType === BuildType.railpack && (
							<Controller
								control={form.control}
								name="railpackVersion"
								render={({ field, fieldState }) => (
									<FormField
										label="Railpack version"
										errorText={fieldState.error?.message}
										description={
											<>
												Choose a Railpack version, or Manual to enter your own.{" "}
												<Link
													href="https://github.com/railwayapp/railpack/releases"
													external
													variant="primary"
													fontSize="body-s"
												>
													View releases
												</Link>
											</>
										}
									>
										{isManualRailpackVersion ? (
											<SpaceBetween size="xs">
												<Input
													value={field.value ?? ""}
													onChange={({ detail }) =>
														field.onChange(detail.value)
													}
													onBlur={field.onBlur}
													placeholder="0.15.4"
												/>
												<Button
													onClick={() => {
														setIsManualRailpackVersion(false);
														field.onChange(DEFAULT_RAILPACK);
													}}
												>
													Use a listed version
												</Button>
											</SpaceBetween>
										) : (
											<Select
												selectedOption={
													railpackOptions.find(
														(o) =>
															o.value === (field.value ?? DEFAULT_RAILPACK),
													) ?? null
												}
												onChange={({ detail }) => {
													if (detail.selectedOption.value === MANUAL) {
														setIsManualRailpackVersion(true);
														field.onChange("");
													} else {
														field.onChange(detail.selectedOption.value);
													}
												}}
												options={railpackOptions}
												filteringType="auto"
												placeholder="Choose a Railpack version"
											/>
										)}
									</FormField>
								)}
							/>
						)}
					</SpaceBetween>
				</Form>
			</form>
		</Container>
	);
};

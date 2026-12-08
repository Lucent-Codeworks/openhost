import Autosuggest, {
	type AutosuggestProps,
} from "@cloudscape-design/components/autosuggest";
import Modal from "@cloudscape-design/components/modal";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { DEPLOY_STATUS } from "~/components/console/service-status";
import {
	extractServices,
	type Services,
} from "~/components/dashboard/settings/users/add-permissions";
import { SERVICE_TYPE_OPTIONS } from "~/components/shared/service-type-icon";
import { api } from "~/utils/api";

// Extended Services type to include environmentId and environmentName for search navigation
type SearchServices = Services & {
	environmentId: string;
	environmentName: string;
};

const extractAllServicesFromProject = (project: any): SearchServices[] => {
	const allServices: SearchServices[] = [];

	// Iterate through all environments in the project
	project.environments?.forEach((environment: any) => {
		const environmentServices = extractServices(environment);
		const servicesWithEnvironmentId: SearchServices[] = environmentServices.map(
			(service) => ({
				...service,
				environmentId: environment.environmentId,
				environmentName: environment.name,
			}),
		);
		allServices.push(...servicesWithEnvironmentId);
	});

	return allServices;
};

const OPEN_SEARCH_EVENT = "openhost:open-search";

export const openSearchCommand = () =>
	window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));

export const SearchCommand = () => {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const { data: session } = api.user.session.useQuery();
	const { data: projects } = api.project.all.useQuery(undefined, {
		enabled: !!session && open,
	});
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery(undefined, {
		enabled: !!session,
	});

	useEffect(() => {
		const down = (e: KeyboardEvent) => {
			if (e.code === "KeyJ" && (e.metaKey || e.ctrlKey)) {
				e.preventDefault();
				setOpen((open) => !open);
			}
		};
		const openFromEvent = () => setOpen(true);
		document.addEventListener("keydown", down);
		window.addEventListener(OPEN_SEARCH_EVENT, openFromEvent);
		return () => {
			document.removeEventListener("keydown", down);
			window.removeEventListener(OPEN_SEARCH_EVENT, openFromEvent);
		};
	}, []);

	const options = useMemo<AutosuggestProps.Options>(() => {
		const projectOptions = (projects ?? []).flatMap((project) => {
			const env =
				project.environments.find((e) => e.isDefault) ??
				project.environments[0];
			return env
				? [
						{
							value: `/dashboard/project/${project.projectId}/environment/${env.environmentId}`,
							label: project.name,
							description: env.name,
						},
					]
				: [];
		});
		const serviceOptions = (projects ?? []).flatMap((project) =>
			extractAllServicesFromProject(project).map((service) => ({
				value: `/dashboard/project/${project.projectId}/environment/${service.environmentId}/services/${service.type}/${service.id}`,
				label: service.name,
				description: `${project.name} / ${service.environmentName}`,
				labelTag:
					SERVICE_TYPE_OPTIONS.find((o) => o.value === service.type)?.label ??
					service.type,
				tags: service.status ? [DEPLOY_STATUS[service.status].label] : [],
			})),
		);
		const pages = [
			{ value: "/dashboard/projects", label: "Projects" },
			{ value: "/dashboard/overview?tab=deployments", label: "Deployments" },
			...(!isCloud
				? [
						...(permissions?.monitoring.read && permissions?.docker.read
							? [{ value: "/dashboard/monitoring", label: "Monitoring" }]
							: []),
						{ value: "/dashboard/traefik", label: "Traefik" },
						{ value: "/dashboard/docker", label: "Docker" },
						{ value: "/dashboard/requests", label: "Requests" },
					]
				: []),
			{ value: "/dashboard/settings/server", label: "Settings" },
		];
		return [
			{ label: "Projects", options: projectOptions },
			{ label: "Services", options: serviceOptions },
			{ label: "Pages", options: pages },
		];
	}, [projects, isCloud, permissions]);

	const close = () => {
		setOpen(false);
		setQuery("");
	};

	return (
		<Modal visible={open} onDismiss={close} header="Go to">
			<Autosuggest
				value={query}
				onChange={({ detail }) => setQuery(detail.value)}
				onSelect={({ detail }) => {
					if (!detail.value.startsWith("/")) return;
					close();
					void router.navigate({ href: detail.value });
				}}
				options={options}
				placeholder="Search projects, services or pages"
				ariaLabel="Search projects, services or pages"
				enteredTextLabel={(value) => `Search for "${value}"`}
				empty="Nothing matches"
				statusType={projects ? "finished" : "loading"}
				loadingText="Loading projects"
				filteringType="auto"
				autoFocus
			/>
		</Modal>
	);
};

import Button from "@cloudscape-design/components/button";
import Box from "@cloudscape-design/components/box";
import Header from "@cloudscape-design/components/header";
import Select from "@cloudscape-design/components/select";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { SERVICE_TYPE_OPTIONS } from "~/components/shared/service-type-icon";
import { matchesSearch } from "~/lib/utils";
import { memberOptions, ResourceActions } from "./resource-actions";
import {
	emptySelection,
	filterTree,
	ResourceTree,
	type Selection,
	selectionSize,
	useProjectTree,
} from "./resource-tree";

const ASSIGNEE_FILTERS = [
	{ value: "all", label: "All users" },
	{ value: "removed", label: "Removed users" },
	{ value: "unassigned", label: "Unassigned" },
];

const STATUS_OPTIONS = [
	{ value: "all", label: "Any status" },
	{ value: "running", label: "Running" },
	{ value: "stopped", label: "Stopped" },
	{ value: "error", label: "Error" },
];

const TYPE_OPTIONS = [
	{ value: "all", label: "Any type" },
	...SERVICE_TYPE_OPTIONS.map(({ value, label }) => ({ value, label })),
];

const STATUS_FILTERS: Record<string, string[]> = {
	running: ["running", "done"],
	stopped: ["idle"],
	error: ["error"],
};

export const ShowProjectAssignments = () => {
	const { projects, assigneeNames, members, isPending } = useProjectTree();
	const [search, setSearch] = useState("");
	const [assignee, setAssignee] = useState("all");
	const [status, setStatus] = useState("all");
	const [type, setType] = useState("all");
	const [selection, setSelection] = useState<Selection>(emptySelection);

	const visible = useMemo(() => {
		const byAssignee = (assignedTo: string | null | undefined) => {
			if (assignee === "all") return true;
			if (assignee === "unassigned") return !assignedTo;
			if (assignee === "removed") {
				return !!assignedTo && !assigneeNames.has(assignedTo);
			}
			return assignedTo === assignee;
		};
		// Status and type only describe services, so with either one set,
		// projects and environments are shown only as containers.
		const serviceFiltersOnly = status !== "all" || type !== "all";
		return filterTree(projects, {
			project: (project) =>
				!serviceFiltersOnly &&
				matchesSearch(search, project.name) &&
				byAssignee(project.assignedTo),
			environment: (environment, project) =>
				!serviceFiltersOnly &&
				matchesSearch(search, project.name, environment.name) &&
				byAssignee(environment.assignedTo),
			service: (service, environment, project) =>
				matchesSearch(search, project.name, environment.name, service.name) &&
				byAssignee(service.assignedTo) &&
				(status === "all" ||
					(STATUS_FILTERS[status] ?? []).includes(service.status ?? "idle")) &&
				(type === "all" || service.type === type),
		});
	}, [projects, assigneeNames, search, assignee, status, type]);
	const isFiltering =
		search.trim() !== "" ||
		assignee !== "all" ||
		status !== "all" ||
		type !== "all";
	const selectedCount = selectionSize(selection);
	const assigneeOptions = [...ASSIGNEE_FILTERS, ...memberOptions(members)];

	const clearFilters = () => {
		setSearch("");
		setAssignee("all");
		setStatus("all");
		setType("all");
	};

	return (
		<ResourceTree
			variant="container"
			projects={visible}
			assigneeNames={assigneeNames}
			selection={selection}
			onSelectionChange={setSelection}
			expandAll={isFiltering}
			loading={isPending}
			header={
				<Header
					variant="h2"
					counter={
						selectedCount > 0 ? `(${selectedCount} selected)` : undefined
					}
					description="Every project, environment and service in this organization, and the user it's assigned to. New items are assigned to whoever creates them. Select items to reassign, start, stop or delete them."
					actions={
						<ResourceActions
							projects={projects}
							members={members}
							selection={selection}
							onDone={() => setSelection(emptySelection())}
						/>
					}
				>
					Project assignments
				</Header>
			}
			filter={
				<div className="flex flex-wrap items-start gap-2">
					<div className="min-w-60 flex-1">
						<TextFilter
							filteringText={search}
							onChange={({ detail }) => setSearch(detail.filteringText)}
							filteringPlaceholder="Search projects, environments and services"
							filteringAriaLabel="Search projects, environments and services"
						/>
					</div>
					<div className="w-56">
						<Select
							selectedOption={
								assigneeOptions.find((option) => option.value === assignee) ??
								null
							}
							onChange={({ detail }) =>
								setAssignee(detail.selectedOption.value ?? "all")
							}
							options={assigneeOptions}
							filteringType="auto"
							filteringPlaceholder="Search by name or email"
							ariaLabel="Filter by assignee"
						/>
					</div>
					<div className="w-36">
						<Select
							selectedOption={
								STATUS_OPTIONS.find((option) => option.value === status) ?? null
							}
							onChange={({ detail }) =>
								setStatus(detail.selectedOption.value ?? "all")
							}
							options={STATUS_OPTIONS}
							ariaLabel="Filter by status"
						/>
					</div>
					<div className="w-40">
						<Select
							selectedOption={
								TYPE_OPTIONS.find((option) => option.value === type) ?? null
							}
							onChange={({ detail }) =>
								setType(detail.selectedOption.value ?? "all")
							}
							options={TYPE_OPTIONS}
							ariaLabel="Filter by service type"
						/>
					</div>
				</div>
			}
			empty={
				isFiltering ? (
					<Box textAlign="center" color="inherit">
						<b>No matches</b>
						<Box variant="p" color="inherit">
							Nothing matches the current filters.
						</Box>
						<Button onClick={clearFilters}>Clear filters</Button>
					</Box>
				) : (
					<Box textAlign="center" color="inherit">
						<b>No projects</b>
						<Box variant="p" color="inherit">
							This organization has no projects yet.
						</Box>
					</Box>
				)
			}
		/>
	);
};

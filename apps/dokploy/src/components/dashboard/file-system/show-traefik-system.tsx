import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import TreeView from "@cloudscape-design/components/tree-view";
import { useState } from "react";
import { api } from "~/utils/api";
import { ShowTraefikFile } from "./show-traefik-file";

interface Entry {
	id: string;
	name: string;
	type: "file" | "directory";
	children?: Entry[];
}

const ROOT = "/etc/dokploy/traefik";

interface Props {
	serverId?: string;
}

export const ShowTraefikSystem = ({ serverId }: Props) => {
	const [file, setFile] = useState<string | null>(null);
	const [expanded, setExpanded] = useState<string[]>([]);
	const {
		data: directories,
		isLoading,
		error,
	} = api.settings.readDirectories.useQuery({ serverId }, { retry: 2 });

	const tree = (
		<TreeView<Entry>
			items={(directories ?? []) as Entry[]}
			ariaLabel="Traefik files"
			getItemId={(item) => item.id}
			getItemChildren={(item) =>
				item.type === "directory" ? item.children : undefined
			}
			expandedItems={expanded}
			onItemToggle={({ detail }) =>
				setExpanded((prev) =>
					detail.expanded
						? [...prev, detail.id]
						: prev.filter((id) => id !== detail.id),
				)
			}
			renderItem={(item) => ({
				icon: (
					<Icon
						name={
							item.type === "directory"
								? expanded.includes(item.id)
									? "folder-open"
									: "folder"
								: "file"
						}
					/>
				),
				content:
					item.type === "file" ? (
						<Button
							variant="inline-link"
							onClick={() => setFile(item.id)}
							ariaLabel={`Edit ${item.name}`}
						>
							{item.id === file ? <strong>{item.name}</strong> : item.name}
						</Button>
					) : (
						item.name
					),
			})}
		/>
	);

	return (
		<SpaceBetween size="l">
			<Header
				variant="h1"
				description={
					<>
						Edit the files and directories in <Box variant="code">{ROOT}</Box>.
					</>
				}
			>
				Traefik file system
			</Header>
			<Alert type="warning">
				Invalid configuration in these files can break Traefik and make your
				applications unreachable.
			</Alert>
			{error ? (
				<Alert type="error">{error.message}</Alert>
			) : isLoading ? (
				<StatusIndicator type="loading">Loading files</StatusIndicator>
			) : !directories?.length ? (
				<Container>
					<Box textAlign="center" color="inherit" padding="l">
						<b>No configuration files</b>
						<Box variant="p" color="inherit">
							There's nothing in <Box variant="code">{ROOT}</Box> on this server
							yet.
						</Box>
					</Box>
				</Container>
			) : (
				<Grid
					gridDefinition={[
						{ colspan: { default: 12, m: 4 } },
						{ colspan: { default: 12, m: 8 } },
					]}
				>
					<Container header={<Header variant="h2">Files</Header>}>
						{tree}
					</Container>
					{file ? (
						<ShowTraefikFile path={file} serverId={serverId} />
					) : (
						<Container>
							<Box textAlign="center" color="inherit" padding="xxl">
								<b>Select a file to edit</b>
								<Box variant="p" color="inherit">
									Pick a file from the tree to view and edit it.
								</Box>
							</Box>
						</Container>
					)}
				</Grid>
			)}
		</SpaceBetween>
	);
};

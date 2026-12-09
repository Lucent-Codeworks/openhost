import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import { validateAndFormatYAML } from "../application/advanced/traefik/update-traefik-config";

const PLACEHOLDER = `http:
  routers:
    router-name:
      rule: Host('domain.com')
      service: container-name
      entryPoints:
        - web
      tls: false
      middlewares: []`;

interface Props {
	path: string;
	serverId?: string;
}

export const ShowTraefikFile = ({ path, serverId }: Props) => {
	const { data, refetch, isLoading } = api.settings.readTraefikFile.useQuery(
		{ path, serverId },
		{ enabled: !!path },
	);
	const { mutateAsync, isPending, error } =
		api.settings.updateTraefikFile.useMutation();
	const [value, setValue] = useState("");
	const [locked, setLocked] = useState(true);
	const [skipValidation, setSkipValidation] = useState(false);
	const [yamlError, setYamlError] = useState<string>();

	useEffect(() => {
		setValue(data || "");
		setYamlError(undefined);
	}, [data]);

	useEffect(() => {
		setLocked(true);
	}, [path]);

	const save = async () => {
		if (!skipValidation) {
			const result = validateAndFormatYAML(value);
			if (!result.valid) {
				setYamlError(result.error || "Invalid YAML");
				return;
			}
		}
		setYamlError(undefined);
		await mutateAsync({ traefikConfig: value, path, serverId })
			.then(() => {
				notify("success", { header: "Traefik file saved" });
				refetch();
			})
			.catch(() =>
				notify("error", { header: "Couldn't save the Traefik file" }),
			);
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description={<span className="break-all">{path}</span>}
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								iconName={locked ? "lock-private" : "unlocked"}
								onClick={() => setLocked((l) => !l)}
							>
								{locked ? "Unlock" : "Lock"}
							</Button>
							<Button
								variant="primary"
								loading={isPending}
								disabled={locked || isLoading}
								onClick={save}
							>
								Save
							</Button>
						</SpaceBetween>
					}
				>
					Traefik config
				</Header>
			}
		>
			<SpaceBetween size="m">
				{error && <Alert type="error">{error.message}</Alert>}
				{isLoading ? (
					<StatusIndicator type="loading">Loading the file</StatusIndicator>
				) : (
					<FormField
						stretch
						errorText={yamlError && <pre>{yamlError}</pre>}
						constraintText={locked ? "Unlock the file to edit it." : undefined}
					>
						<CodeEditor
							lineWrapping
							wrapperClassName="h-140 font-mono"
							placeholder={PLACEHOLDER}
							value={value}
							onChange={setValue}
							disabled={locked}
						/>
					</FormField>
				)}
				<FormField
					description={
						<>
							Traefik dynamic configs can use Go templates (e.g.{" "}
							<Box variant="code">{"{{range}}"}</Box>), which fail standard YAML
							validation.
						</>
					}
				>
					<Checkbox
						checked={skipValidation}
						onChange={({ detail }) => setSkipValidation(detail.checked)}
					>
						Skip YAML validation
					</Checkbox>
				</FormField>
			</SpaceBetween>
		</Container>
	);
};

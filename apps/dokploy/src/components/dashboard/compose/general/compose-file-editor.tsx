import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useRef, useState } from "react";
import { notify } from "~/components/console/notify";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import { validateAndFormatYAML } from "../../application/advanced/traefik/update-traefik-config";

interface Props {
	composeId: string;
}

const PLACEHOLDER = `services:
  web:
    image: nginx
    ports:
      - "80:80"
`;

export const ComposeFileEditor = ({ composeId }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canUpdate = permissions?.service.create ?? false;
	const utils = api.useUtils();
	const { data, refetch } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);
	const { mutateAsync, isPending } = api.compose.update.useMutation();
	const [value, setValue] = useState("");
	const [error, setError] = useState<string>();

	useEffect(() => {
		if (data) setValue(data.composeFile || "");
	}, [data]);

	const dirty = data !== undefined && value !== (data.composeFile || "");

	const save = async () => {
		const { valid, error } = validateAndFormatYAML(value);
		if (!valid) {
			setError(error || "Invalid YAML");
			return;
		}
		setError(undefined);
		await mutateAsync({
			composeId,
			composeFile: value,
			composePath: "./docker-compose.yml",
			sourceType: "raw",
		})
			.then(async () => {
				notify("success", { header: "Compose file saved" });
				await refetch();
				await utils.compose.getConvertedCompose.invalidate({ composeId });
			})
			.catch((err) =>
				notify("error", {
					header: "Couldn't save the compose file",
					content: err.message,
				}),
			);
	};

	// The keydown listener is registered once, so it reads the latest save through a ref.
	const saveRef = useRef(save);
	saveRef.current = save;
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
				e.preventDefault();
				void saveRef.current();
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, []);

	return (
		<SpaceBetween size="m">
			<FormField
				label="Compose file"
				description={
					<>
						The Docker Compose file for this service. Save with Ctrl+S or ⌘S.
						{dirty && (
							<Box variant="span" color="text-status-warning">
								{" "}
								Unsaved changes.
							</Box>
						)}
					</>
				}
				errorText={error}
				stretch
			>
				<CodeEditor
					language="yaml"
					value={value}
					wrapperClassName="h-140 font-mono"
					placeholder={PLACEHOLDER}
					readOnly={!canUpdate}
					onChange={(next) => {
						setValue(next);
						setError(undefined);
					}}
				/>
			</FormField>
			{canUpdate && (
				<Box float="right">
					<Button variant="primary" loading={isPending} onClick={save}>
						Save
					</Button>
				</Box>
			)}
		</SpaceBetween>
	);
};

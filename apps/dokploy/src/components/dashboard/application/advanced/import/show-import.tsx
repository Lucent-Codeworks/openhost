import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { warnSkippedDomains } from "~/components/shared/skipped-domains-toast";
import { api, type RouterOutputs } from "~/utils/api";

interface Props {
	composeId: string;
}

type TemplateInfo = RouterOutputs["compose"]["processTemplate"];

export const ShowImport = ({ composeId }: Props) => {
	const [base64, setBase64] = useState("");
	const [templateInfo, setTemplateInfo] = useState<TemplateInfo | null>(null);
	const utils = api.useUtils();
	const processTemplate = api.compose.processTemplate.useMutation();
	const importTemplate = api.compose.import.useMutation();

	const onLoad = async () => {
		if (!base64.trim()) {
			notify("error", { header: "Paste a base64 template first" });
			return;
		}
		try {
			setTemplateInfo(await processTemplate.mutateAsync({ composeId, base64 }));
		} catch {
			notify("error", { header: "Error reading the template" });
		}
	};

	const onImport = async () => {
		try {
			const { skippedDomains } = await importTemplate.mutateAsync({
				composeId,
				base64,
			});
			notify("success", { header: "Template imported" });
			warnSkippedDomains(skippedDomains);
			await utils.compose.one.invalidate({ composeId });
			setTemplateInfo(null);
			setBase64("");
		} catch (error) {
			notify("error", {
				header: "Error importing the template",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const template = templateInfo?.template;

	return (
		<>
			<Container
				header={
					<Header
						variant="h2"
						description="Import a base64-encoded template into this service."
						actions={
							<Button loading={processTemplate.isPending} onClick={onLoad}>
								Review template
							</Button>
						}
					>
						Import
					</Header>
				}
			>
				<SpaceBetween size="m">
					<Alert type="warning">
						Importing replaces this service's environment variables, mounts and
						domains.
					</Alert>
					<FormField label="Template (base64)" stretch>
						<Textarea
							value={base64}
							rows={8}
							placeholder="Paste the base64 template"
							onChange={({ detail }) => setBase64(detail.value)}
						/>
					</FormField>
				</SpaceBetween>
			</Container>
			<Modal
				visible={!!templateInfo}
				onDismiss={() => setTemplateInfo(null)}
				size="large"
				header="Review template"
				footer={
					<ModalFooter
						onCancel={() => setTemplateInfo(null)}
						primaryLabel="Import"
						onPrimary={onImport}
						loading={importTemplate.isPending}
					/>
				}
			>
				<SpaceBetween size="m">
					<Alert type="warning">
						This replaces the service's environment variables, mounts and
						domains.
					</Alert>
					<ExpandableSection headerText="Docker Compose" defaultExpanded>
						<div className="max-h-[45vh] overflow-auto">
							<CodeEditor
								language="yaml"
								value={templateInfo?.compose || ""}
								className="font-mono"
								readOnly
							/>
						</div>
					</ExpandableSection>
					{!!template?.domains.length && (
						<ExpandableSection
							headerText="Domains"
							headerCounter={`(${template.domains.length})`}
						>
							<Table
								variant="embedded"
								items={template.domains}
								columnDefinitions={[
									{
										id: "service",
										header: "Service",
										cell: (d) => d.serviceName,
									},
									{ id: "port", header: "Port", cell: (d) => d.port },
									{ id: "host", header: "Host", cell: (d) => d.host || "-" },
									{ id: "path", header: "Path", cell: (d) => d.path || "-" },
								]}
							/>
						</ExpandableSection>
					)}
					{!!template?.envs.length && (
						<ExpandableSection
							headerText="Environment variables"
							headerCounter={`(${template.envs.length})`}
						>
							<Box variant="code">
								<span className="whitespace-pre-wrap break-all">
									{template.envs.join("\n")}
								</span>
							</Box>
						</ExpandableSection>
					)}
					{!!template?.mounts.length && (
						<ExpandableSection
							headerText="Mounts"
							headerCounter={`(${template.mounts.length})`}
						>
							<SpaceBetween size="xs">
								{template.mounts.map((mount) => (
									<ExpandableSection
										key={mount.filePath}
										variant="footer"
										headerText={mount.filePath}
									>
										<div className="max-h-[40vh] overflow-auto">
											<CodeEditor
												language="yaml"
												value={mount.content}
												className="font-mono"
												readOnly
											/>
										</div>
									</ExpandableSection>
								))}
							</SpaceBetween>
						</ExpandableSection>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};

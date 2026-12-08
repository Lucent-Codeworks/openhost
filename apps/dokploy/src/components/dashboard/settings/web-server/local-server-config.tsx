import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { RhfInput } from "~/components/kit/rhf";

const Schema = z.object({
	port: z.number().min(1, "Port must be higher than 0"),
	username: z.string().min(1, "Username is required"),
});

type Schema = z.infer<typeof Schema>;

const DEFAULT_LOCAL_SERVER_DATA: Schema = {
	port: 22,
	username: "root",
};

/** Returns local server data for use with local server terminal */
export const getLocalServerData = () => {
	try {
		const localServerData = localStorage.getItem("localServerData");
		const parsedLocalServerData = localServerData
			? (JSON.parse(localServerData) as typeof DEFAULT_LOCAL_SERVER_DATA)
			: DEFAULT_LOCAL_SERVER_DATA;

		return parsedLocalServerData;
	} catch {
		return DEFAULT_LOCAL_SERVER_DATA;
	}
};

interface Props {
	onSave: () => void;
}

const LocalServerConfig = ({ onSave }: Props) => {
	const form = useForm<Schema>({
		defaultValues: getLocalServerData(),
		resolver: zodResolver(Schema),
	});

	const onSubmit = form.handleSubmit((data: Schema) => {
		localStorage.setItem("localServerData", JSON.stringify(data));
		form.reset(data);
		onSave();
	});

	return (
		<ExpandableSection headerText="Connection settings" variant="footer">
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void onSubmit();
				}}
			>
				<SpaceBetween size="m">
					<ColumnLayout columns={2}>
						<RhfInput
							control={form.control}
							name="port"
							label="SSH port"
							type="number"
							inputMode="numeric"
						/>
						<RhfInput
							control={form.control}
							name="username"
							label="Username"
							placeholder="root"
						/>
					</ColumnLayout>
					<Box float="right">
						<Button formAction="submit" disabled={!form.formState.isDirty}>
							Save
						</Button>
					</Box>
				</SpaceBetween>
			</form>
		</ExpandableSection>
	);
};

export default LocalServerConfig;

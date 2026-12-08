import Header from "@cloudscape-design/components/header";
import type { ReactNode } from "react";

export const PageHeader = ({
	title,
	counter,
	description,
	actions,
}: {
	title: ReactNode;
	counter?: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
}) => (
	<Header
		variant="h1"
		counter={counter === undefined ? undefined : `(${counter})`}
		description={description}
		actions={actions}
	>
		{title}
	</Header>
);

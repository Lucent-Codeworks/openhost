import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import type { ReactNode } from "react";

interface Props {
	eyebrow: ReactNode;
	title: ReactNode;
	children?: ReactNode;
}

export const ScreenHeading = ({ eyebrow, title, children }: Props) => (
	<div>
		<Box variant="small" color="text-status-info" fontWeight="bold">
			{eyebrow}
		</Box>
		<Header variant="h1" description={children}>
			{title}
		</Header>
	</div>
);

export const BackLink = ({ onClick }: { onClick: () => void }) => (
	<Button variant="link" iconName="angle-left" onClick={onClick}>
		Back
	</Button>
);

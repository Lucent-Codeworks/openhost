import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { ScreenHeading } from "../cloud/screen-heading";

interface Props {
	onNext: () => void;
}

const points = [
	{
		title: "Deploy from Git or Docker",
		description:
			"Push a repo, a compose file, or a container image and go live.",
	},
	{
		title: "One-click templates",
		description:
			"WordPress, databases, and dozens of open source apps, pre-wired.",
	},
	{
		title: "Your own servers",
		description: "Runs on infrastructure you control, with no vendor lock-in.",
	},
];

export const WelcomeStep = ({ onNext }: Props) => (
	<SpaceBetween size="xxl">
		<ScreenHeading eyebrow="Welcome" title="Let's get your first app live.">
			It takes a few steps: create a project and ship something. You'll have a
			working URL by the end.
		</ScreenHeading>
		<ColumnLayout columns={3} variant="text-grid">
			{points.map((point) => (
				<div key={point.title}>
					<Box variant="h3">{point.title}</Box>
					<Box variant="p" color="text-body-secondary">
						{point.description}
					</Box>
				</div>
			))}
		</ColumnLayout>
		<Button variant="primary" onClick={onNext}>
			Get started
		</Button>
	</SpaceBetween>
);

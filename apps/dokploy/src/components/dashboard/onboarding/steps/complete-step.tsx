import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import ConfettiExplosion from "react-confetti-explosion";
import { ScreenHeading } from "../cloud/screen-heading";

interface Props {
	projectId?: string;
	environmentId?: string;
	onFinish: () => void | Promise<void>;
}

const FEATURES = [
	{
		title: "Databases",
		description: "Postgres, MySQL, MongoDB, Redis and more, one click away.",
	},
	{
		title: "Custom domains",
		description: "Attach your own domains and get automatic HTTPS.",
	},
	{
		title: "CI/CD",
		description: "Auto-deploy on every push from GitHub, GitLab or Bitbucket.",
	},
	{
		title: "Team collaboration",
		description: "Invite teammates with fine-grained permissions.",
	},
];

/** What to try next, shown once setup is done. */
export const NextSteps = () => (
	<ColumnLayout columns={2} variant="text-grid">
		{FEATURES.map((feature) => (
			<div key={feature.title}>
				<Box variant="h3">{feature.title}</Box>
				<Box variant="p" color="text-body-secondary">
					{feature.description}
				</Box>
			</div>
		))}
	</ColumnLayout>
);

export const Confetti = () => {
	const [show, setShow] = useState(false);
	useEffect(() => setShow(true), []);
	return (
		<div className="pointer-events-none fixed inset-x-0 top-0 flex justify-center">
			{show && (
				<ConfettiExplosion
					duration={3000}
					force={0.35}
					particleCount={200}
					width={1200}
					zIndex={60}
				/>
			)}
		</div>
	);
};

export const CompleteStep = ({ projectId, environmentId, onFinish }: Props) => {
	const navigate = useNavigate();
	const [isFinishing, setIsFinishing] = useState(false);

	const handleFinish = async () => {
		setIsFinishing(true);
		await onFinish();
		navigate(
			projectId && environmentId
				? {
						to: "/dashboard/project/$projectId/environment/$environmentId",
						params: { projectId, environmentId },
					}
				: { to: "/dashboard/projects" },
		);
	};

	return (
		<SpaceBetween size="xxl">
			<Confetti />
			<ScreenHeading eyebrow="Done" title="You're all set.">
				Here's some of what else you can do.
			</ScreenHeading>
			<NextSteps />
			<Button variant="primary" loading={isFinishing} onClick={handleFinish}>
				Go to my project
			</Button>
		</SpaceBetween>
	);
};

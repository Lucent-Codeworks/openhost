import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
	Confetti,
	NextSteps,
} from "~/components/dashboard/onboarding/steps/complete-step";
import { DeployStep } from "~/components/dashboard/onboarding/steps/deploy-step";
import { ProjectStep } from "~/components/dashboard/onboarding/steps/project-step";
import { ServerStep } from "~/components/dashboard/onboarding/steps/server-step";
import { api } from "~/utils/api";

const STEPS = ["welcome", "project", "server", "deploy", "complete"] as const;
type StepId = (typeof STEPS)[number];

export const WelcomeSubscription = () => {
	const navigate = useNavigate();
	const [isOpen, setIsOpen] = useState(true);
	const [current, setCurrent] = useState<StepId>("welcome");

	// Any checkout success lands here, including an existing customer
	// upgrading their plan, so "New project" only belongs in the flow when they
	// don't have one yet.
	const { data: projects } = api.project.all.useQuery();
	const hasExistingProject = (projects?.length ?? 0) > 0;
	const visibleSteps = hasExistingProject
		? STEPS.filter((step) => step !== "project")
		: [...STEPS];
	const index = visibleSteps.indexOf(current);
	const isLast = index === visibleSteps.length - 1;
	const goNext = () => {
		const next = visibleSteps[index + 1];
		if (next) setCurrent(next);
	};

	const [environmentId, setEnvironmentId] = useState<string | undefined>();
	const firstExistingProjectId = projects?.[0]?.projectId;
	const { data: existingEnvironments } = api.environment.byProjectId.useQuery(
		{ projectId: firstExistingProjectId ?? "" },
		{ enabled: !!firstExistingProjectId && !environmentId },
	);
	const resolvedEnvironmentId =
		environmentId ?? existingEnvironments?.[0]?.environmentId;

	const close = (to: "/dashboard/settings/servers" | "/dashboard/home") => {
		setIsOpen(false);
		navigate({ to });
	};

	return (
		<Modal
			visible={isOpen}
			size="large"
			onDismiss={() => close("/dashboard/settings/servers")}
			header={`Step ${index + 1} of ${visibleSteps.length}`}
			footer={
				!isLast && (
					<Box float="right">
						<Button
							variant="link"
							onClick={() => close("/dashboard/settings/servers")}
						>
							Skip for now
						</Button>
					</Box>
				)
			}
		>
			{current === "welcome" && (
				<SpaceBetween size="l">
					<Header
						variant="h2"
						description="Thanks for subscribing, you're all set up. Next, connect a server so you can start deploying."
					>
						Welcome to openhost
					</Header>
					<Button variant="primary" onClick={goNext}>
						Get started
					</Button>
				</SpaceBetween>
			)}
			{current === "project" && (
				<ProjectStep
					plainTitle
					onNext={(project) => {
						setEnvironmentId(project.environmentId);
						goNext();
					}}
				/>
			)}
			{current === "server" && <ServerStep plainTitle onNext={goNext} />}
			{current === "deploy" && (
				<DeployStep
					plainTitle
					environmentId={resolvedEnvironmentId}
					onNext={goNext}
				/>
			)}
			{current === "complete" && (
				<SpaceBetween size="l">
					<Confetti />
					<Header
						variant="h2"
						description="Your server is connected. Here's some of what you can do next."
					>
						You're all set
					</Header>
					<NextSteps />
					<Button variant="primary" onClick={() => close("/dashboard/home")}>
						Go to dashboard
					</Button>
				</SpaceBetween>
			)}
		</Modal>
	);
};

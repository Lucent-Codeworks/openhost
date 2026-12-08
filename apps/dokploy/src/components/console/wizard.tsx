import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import CloudscapeWizard from "@cloudscape-design/components/wizard";
import { type ReactNode, useState } from "react";

export type WizardStep = {
	id: string;
	title: string;
	description?: ReactNode;
	optional?: boolean;
	/** Steps that don't apply to the current choices are passed over. */
	skipped?: boolean;
	content: ReactNode | ((wizard: WizardControls) => ReactNode);
	/** Resolves false to keep the user on the step, e.g. after a failed validation. */
	validate?: () => Promise<boolean>;
};

export type WizardControls = {
	/** Jumps to a step by id; used by review sections to go back and edit. */
	goTo: (stepId: string) => void;
};

/** A Cloudscape wizard whose steps can validate before moving on. */
export const Wizard = ({
	steps,
	onCancel,
	onSubmit,
	submitLabel,
	submitting,
}: {
	steps: WizardStep[];
	onCancel: () => void;
	onSubmit: () => void;
	submitLabel: string;
	submitting?: boolean;
}) => {
	const visible = steps.filter((step) => !step.skipped);
	const [activeId, setActiveId] = useState(visible[0]?.id);
	const [validating, setValidating] = useState(false);
	const found = visible.findIndex((step) => step.id === activeId);
	// A step can become skipped while it's active, e.g. when the source
	// changes; fall back to the first step rather than a missing one.
	const activeIndex = found === -1 ? 0 : found;

	const goTo = async (index: number) => {
		const active = visible[activeIndex];
		if (index > activeIndex && active?.validate) {
			setValidating(true);
			const valid = await active.validate().finally(() => setValidating(false));
			if (!valid) return;
		}
		const target = visible[index];
		if (target) setActiveId(target.id);
	};

	const controls: WizardControls = {
		goTo: (stepId) => {
			const index = visible.findIndex((step) => step.id === stepId);
			if (index !== -1) setActiveId(stepId);
		},
	};

	return (
		<CloudscapeWizard
			activeStepIndex={activeIndex}
			onNavigate={({ detail }) => void goTo(detail.requestedStepIndex)}
			onCancel={onCancel}
			onSubmit={onSubmit}
			isLoadingNextStep={validating || submitting}
			submitButtonText={submitLabel}
			allowSkipTo
			i18nStrings={{
				stepNumberLabel: (n) => `Step ${n}`,
				collapsedStepsLabel: (n, total) => `Step ${n} of ${total}`,
				skipToButtonLabel: (step) => `Skip to ${step.title}`,
				navigationAriaLabel: "Steps",
				cancelButton: "Cancel",
				previousButton: "Previous",
				nextButton: "Next",
				optional: "optional",
			}}
			steps={visible.map((step) => ({
				title: step.title,
				description: step.description,
				isOptional: step.optional,
				content:
					typeof step.content === "function"
						? step.content(controls)
						: step.content,
			}))}
		/>
	);
};

/** A review section with an Edit button back to the step that owns it. */
export const WizardReviewSection = ({
	title,
	onEdit,
	children,
}: {
	title: string;
	onEdit: () => void;
	children: ReactNode;
}) => (
	<Container
		header={
			<Header variant="h2" actions={<Button onClick={onEdit}>Edit</Button>}>
				{title}
			</Header>
		}
	>
		{children}
	</Container>
);

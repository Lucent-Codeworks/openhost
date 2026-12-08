import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import type { ReactNode } from "react";
import { StatusIndicator } from "~/components/console/status-indicator";
import { Logo } from "~/components/shared/logo";

export interface ShellStep {
	id: string;
	title: string;
	onSelect?: () => void;
}

interface Props {
	steps: ShellStep[];
	currentIndex: number;
	onSkip?: () => void;
	skipLabel?: string;
	children: ReactNode;
}

/** The full-screen frame of the setup flow: steps on the left, the step on the right. */
export const OnboardingShell = ({
	steps,
	currentIndex,
	onSkip,
	skipLabel = "Skip setup",
	children,
}: Props) => (
	<div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background md:flex-row">
		<aside className="shrink-0 border-b p-6 md:w-72 md:border-r md:border-b-0">
			<SpaceBetween size="xl">
				<SpaceBetween direction="horizontal" size="xs" alignItems="center">
					<Logo className="size-7" />
					<Box variant="h3" padding="n">
						openhost
					</Box>
				</SpaceBetween>
				<ol className="hidden md:block">
					<SpaceBetween size="s">
						{steps.map((step, index) => {
							const isDone = index < currentIndex;
							const isCurrent = index === currentIndex;
							return (
								<li key={step.id} aria-current={isCurrent ? "step" : undefined}>
									{isDone && step.onSelect ? (
										<Button variant="inline-link" onClick={step.onSelect}>
											<StatusIndicator type="success">
												{step.title}
											</StatusIndicator>
										</Button>
									) : (
										<Box
											fontWeight={isCurrent ? "bold" : "normal"}
											color={
												isCurrent
													? "text-body-secondary"
													: "text-status-inactive"
											}
										>
											{isDone ? (
												<StatusIndicator type="success">
													{step.title}
												</StatusIndicator>
											) : (
												`${index + 1}. ${step.title}`
											)}
										</Box>
									)}
								</li>
							);
						})}
					</SpaceBetween>
				</ol>
				{onSkip && (
					<Button variant="link" onClick={onSkip}>
						{skipLabel}
					</Button>
				)}
			</SpaceBetween>
		</aside>
		<main className="flex-1">
			<div className="mx-auto w-full max-w-4xl px-6 py-10 lg:py-16">
				{children}
			</div>
		</main>
	</div>
);

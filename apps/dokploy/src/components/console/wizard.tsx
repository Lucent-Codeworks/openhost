import { Check } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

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

const nextIndex = (steps: WizardStep[], from: number, direction: 1 | -1) => {
	let index = from + direction;
	while (steps[index]?.skipped) index += direction;
	return index;
};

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
	const [activeIndex, setActiveIndex] = useState(0);
	const [furthestIndex, setFurthestIndex] = useState(0);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const isFirstRender = useRef(true);

	const active = steps[activeIndex] ?? steps[0];
	const lastIndex = steps.length - 1;
	const isLast = activeIndex === lastIndex;
	const visibleSteps = steps.filter((step) => !step.skipped);
	const visibleNumber = active ? visibleSteps.indexOf(active) + 1 : 0;

	// Moves focus to the new step so keyboard and screen reader users start
	// at its heading rather than on the button they just pressed.
	useEffect(() => {
		if (isFirstRender.current) {
			isFirstRender.current = false;
			return;
		}
		headingRef.current?.focus();
	}, [activeIndex]);

	const goTo = async (index: number) => {
		if (index === activeIndex || steps[index]?.skipped) return;
		if (index > activeIndex && active?.validate && !(await active.validate())) {
			return;
		}
		setActiveIndex(index);
		setFurthestIndex((furthest) => Math.max(furthest, index));
	};

	// Stops at the next required step, or the last one when all that's left
	// is optional.
	const skipToReview = () => {
		const target = steps.findIndex(
			(step, index) => index > activeIndex && !step.skipped && !step.optional,
		);
		return goTo(target === -1 ? lastIndex : target);
	};

	const controls: WizardControls = {
		goTo: (stepId) => {
			const index = steps.findIndex((step) => step.id === stepId);
			if (index !== -1) goTo(index);
		},
	};

	if (!active) return null;

	return (
		<div className="flex flex-col gap-6 md:flex-row md:items-start">
			<nav
				aria-label="Steps"
				className="md:sticky md:top-(--topbar-offset) md:w-56 md:shrink-0 md:pt-2"
			>
				<p className="text-sm text-muted-foreground md:hidden">
					Step {visibleNumber} of {visibleSteps.length}
				</p>
				<ol className="hidden flex-col gap-1 md:flex">
					{steps.map((step, index) => {
						if (step.skipped) return null;
						const number = visibleSteps.indexOf(step) + 1;
						const isActive = index === activeIndex;
						const reachable = index <= furthestIndex;
						return (
							<li key={step.id}>
								<button
									type="button"
									disabled={!reachable || isActive}
									onClick={() => goTo(index)}
									aria-current={isActive ? "step" : undefined}
									className={cn(
										"flex w-full flex-col items-start rounded-md border-l-2 border-transparent px-3 py-1.5 text-left",
										isActive && "border-primary bg-accent",
										reachable &&
											!isActive &&
											"hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
										!reachable && "cursor-default",
									)}
								>
									<span className="flex items-center gap-1 text-xs text-muted-foreground">
										Step {number}
										{step.optional && " - optional"}
										{reachable && !isActive && (
											<Check
												aria-label="visited"
												className="size-3 text-success"
											/>
										)}
									</span>
									<span
										className={cn(
											"text-sm",
											isActive
												? "font-bold"
												: reachable
													? "text-primary"
													: "text-muted-foreground",
										)}
									>
										{step.title}
									</span>
								</button>
							</li>
						);
					})}
				</ol>
			</nav>

			<div className="flex min-w-0 flex-1 flex-col gap-4">
				<div>
					<h2
						ref={headingRef}
						tabIndex={-1}
						className="text-xl font-bold outline-none"
					>
						{active.title}
						{active.optional && (
							<span className="ml-2 text-sm font-normal text-muted-foreground italic">
								optional
							</span>
						)}
					</h2>
					{active.description && (
						<p className="mt-1 text-sm text-muted-foreground">
							{active.description}
						</p>
					)}
				</div>

				{typeof active.content === "function"
					? active.content(controls)
					: active.content}

				<div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
					<Button
						type="button"
						variant="ghost"
						onClick={onCancel}
						disabled={submitting}
					>
						Cancel
					</Button>
					{active.optional && !isLast && (
						<Button type="button" variant="outline" onClick={skipToReview}>
							Skip to review
						</Button>
					)}
					{activeIndex > 0 && (
						<Button
							type="button"
							variant="outline"
							onClick={() => goTo(nextIndex(steps, activeIndex, -1))}
							disabled={submitting}
						>
							Previous
						</Button>
					)}
					{isLast ? (
						<Button type="button" onClick={onSubmit} isLoading={submitting}>
							{submitLabel}
						</Button>
					) : (
						<Button
							type="button"
							onClick={() => goTo(nextIndex(steps, activeIndex, 1))}
						>
							Next
						</Button>
					)}
				</div>
			</div>
		</div>
	);
};

/** A review section with an Edit link back to the step that owns it. */
export const WizardReviewSection = ({
	title,
	onEdit,
	children,
}: {
	title: string;
	onEdit: () => void;
	children: ReactNode;
}) => (
	<section className="rounded-lg border bg-card">
		<div className="flex items-center justify-between border-b px-4 py-2.5">
			<h3 className="font-bold">{title}</h3>
			<Button type="button" variant="outline" size="sm" onClick={onEdit}>
				Edit
			</Button>
		</div>
		<div className="p-4">{children}</div>
	</section>
);

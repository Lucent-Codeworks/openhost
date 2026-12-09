import CloudscapeContainer from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import type { ReactNode } from "react";

export const Container = ({
	header,
	footer,
	children,
	disableContentPadding,
	className,
}: {
	header?: ReactNode;
	footer?: ReactNode;
	children: ReactNode;
	disableContentPadding?: boolean;
	className?: string;
}) => {
	const container = (
		<CloudscapeContainer
			header={header}
			footer={footer}
			disableContentPaddings={disableContentPadding}
		>
			{children}
		</CloudscapeContainer>
	);
	return className ? <div className={className}>{container}</div> : container;
};

export const ContainerHeader = ({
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
		variant="h2"
		counter={counter === undefined ? undefined : `(${counter})`}
		description={description}
		actions={actions}
	>
		{title}
	</Header>
);

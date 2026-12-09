import {
	cloneElement,
	isValidElement,
	type ReactElement,
	type ReactNode,
} from "react";

type Clickable = { onClick?: (...args: never[]) => void };

/**
 * Makes a caller-supplied element open a modal. Cloudscape modals are
 * controlled, so instead of Radix's `DialogTrigger asChild` the child's own
 * onClick is wrapped to call `onOpen` as well.
 */
export const Trigger = ({
	children,
	onOpen,
}: {
	children: ReactNode;
	onOpen: () => void;
}) => {
	if (!isValidElement<Clickable>(children)) return null;
	const element = children as ReactElement<Clickable>;
	const own = element.props.onClick as
		| ((...args: unknown[]) => void)
		| undefined;
	return cloneElement(element, {
		onClick: ((...args: unknown[]) => {
			own?.(...args);
			onOpen();
		}) as Clickable["onClick"],
	});
};

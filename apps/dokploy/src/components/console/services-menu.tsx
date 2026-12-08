import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	borderRadiusDropdown,
	borderWidthDropdown,
	colorBackgroundContainerContent,
	colorBorderDividerDefault,
	colorBorderDropdownContainer,
	shadowContainerActive,
	spaceScaledL,
} from "@cloudscape-design/design-tokens";
import { useEffect, useRef, useState } from "react";
import type { SingleNavItem } from "../layouts/side";
import { groupNavItems, useConsoleMenu } from "./console-menu";
import { useFavorites } from "./favorites";
import { useFollow } from "./use-follow";

// Category tiles in the style of a cloud console's service icons. Each colour
// keeps a white glyph above 4.5:1 contrast.
const CATEGORY_COLOR: Record<string, string> = {
	Resources: "#c45500",
	Operations: "#b0285f",
	Infrastructure: "#2464a8",
	Integrations: "#6b3fb8",
	Organization: "#b3261e",
	Account: "#1f7a56",
};

const ServiceIcon = ({
	item,
	category,
}: {
	item: SingleNavItem;
	category: string;
}) => {
	const Icon = item.icon;
	const color = CATEGORY_COLOR[category] ?? "#545b64";
	return (
		<span
			aria-hidden
			className="flex size-6 shrink-0 items-center justify-center rounded-[4px] text-white"
			style={{ background: color }}
		>
			{Icon && <Icon className="size-3.5" />}
		</span>
	);
};

const ServiceItem = ({
	item,
	category,
	isFavorite,
	onToggleFavorite,
	onNavigate,
}: {
	item: SingleNavItem;
	category: string;
	isFavorite: boolean;
	onToggleFavorite: () => void;
	onNavigate: () => void;
}) => {
	const follow = useFollow();
	return (
		<li className="flex items-center gap-2 py-0.5">
			<ServiceIcon item={item} category={category} />
			<span className="min-w-0 flex-1">
				<Link
					href={item.url}
					onFollow={(event) => {
						follow(event);
						onNavigate();
					}}
				>
					{item.title}
				</Link>
			</span>
			<Button
				variant="inline-icon"
				iconName={isFavorite ? "star-filled" : "star"}
				ariaLabel={
					isFavorite
						? `Remove ${item.title} from favorites`
						: `Add ${item.title} to favorites`
				}
				onClick={onToggleFavorite}
			/>
		</li>
	);
};

const PANEL_WIDTH = 832;
const EDGE = 8;

const isVisible = (el: HTMLElement) => {
	const rect = el.getBoundingClientRect();
	return (
		rect.width > 0 &&
		rect.left >= 0 &&
		rect.right <= window.innerWidth &&
		!el.closest("[aria-hidden='true']")
	);
};

// TopNavigation doesn't expose its utility buttons, and it renders a hidden
// copy of them off-screen to measure what fits. The clicked button still has
// focus when the panel opens, so anchor to that; otherwise find the visible
// one by label. When Services has collapsed into the overflow menu, open at
// the edge.
const anchorPosition = () => {
	const nav = document.getElementById("console-top-nav");
	const focused = document.activeElement;
	const button =
		focused instanceof HTMLElement &&
		nav?.contains(focused) &&
		focused.textContent?.trim() === "Services"
			? focused
			: Array.from(nav?.querySelectorAll<HTMLElement>("button, a") ?? []).find(
					(el) => el.textContent?.trim() === "Services" && isVisible(el),
				);
	const top = (nav?.getBoundingClientRect().bottom ?? 0) + 4;
	if (!button) return { top, left: EDGE };
	const width = Math.min(PANEL_WIDTH, window.innerWidth - EDGE * 2);
	const left = Math.min(
		button.getBoundingClientRect().left,
		window.innerWidth - width - EDGE,
	);
	return { top, left: Math.max(EDGE, left) };
};

/**
 * Wide, categorised services panel. TopNavigation's own dropdowns are
 * single-column lists, which doesn't scale to this many entries.
 */
export const ServicesPanel = ({
	open,
	onClose,
}: {
	open: boolean;
	onClose: () => void;
}) => {
	const panelRef = useRef<HTMLDivElement>(null);
	const [position, setPosition] = useState({ top: 0, left: 8 });
	const { home, settings } = useConsoleMenu();
	const { favorites, toggle } = useFavorites();
	const groups = groupNavItems([...home, ...settings]);
	const allItems = groups.flatMap((group) => group.items);
	const favoriteItems = favorites
		.map((url) => allItems.find((item) => item.url === url))
		.filter((item): item is SingleNavItem => !!item);

	useEffect(() => {
		if (!open) return;
		const place = () => setPosition(anchorPosition());
		place();
		window.addEventListener("resize", place);
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as Node;
			// The top bar's own button toggles the panel.
			if (panelRef.current?.contains(target)) return;
			if (document.getElementById("console-top-nav")?.contains(target)) return;
			onClose();
		};
		document.addEventListener("keydown", onKeyDown);
		document.addEventListener("pointerdown", onPointerDown);
		return () => {
			document.removeEventListener("keydown", onKeyDown);
			document.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("resize", place);
		};
	}, [open, onClose]);

	if (!open) return null;

	const categoryOf = (url: string) =>
		groups.find((group) => group.items.some((i) => i.url === url))?.title ?? "";

	const renderItem = (item: SingleNavItem) => (
		<ServiceItem
			key={item.url}
			item={item}
			category={categoryOf(item.url)}
			isFavorite={favorites.includes(item.url)}
			onToggleFavorite={() => toggle(item.url)}
			onNavigate={onClose}
		/>
	);

	return (
		<div
			ref={panelRef}
			role="dialog"
			aria-label="Services"
			className="fixed z-1001 max-h-[calc(100svh-5rem)] w-[min(52rem,calc(100vw-1rem))] overflow-y-auto"
			style={{
				top: position.top,
				left: position.left,
				padding: spaceScaledL,
				background: colorBackgroundContainerContent,
				border: `${borderWidthDropdown} solid ${colorBorderDropdownContainer}`,
				borderRadius: borderRadiusDropdown,
				boxShadow: shadowContainerActive,
			}}
		>
			<SpaceBetween size="l">
				<div
					style={{
						paddingBottom: spaceScaledL,
						borderBottom: `1px solid ${colorBorderDividerDefault}`,
					}}
				>
					<Box variant="h3" padding={{ bottom: "xs" }}>
						Favorites
					</Box>
					{favoriteItems.length > 0 ? (
						<ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 md:grid-cols-3">
							{favoriteItems.map(renderItem)}
						</ul>
					) : (
						<Box color="text-body-secondary">
							Star a page to pin it here and at the top of the side navigation.
						</Box>
					)}
				</div>
				<ColumnLayout columns={3} minColumnWidth={200}>
					{groups.map((group) => (
						<div key={group.title}>
							<Box variant="h3" padding={{ bottom: "xs" }}>
								{group.title}
							</Box>
							<ul className="flex flex-col">{group.items.map(renderItem)}</ul>
						</div>
					))}
				</ColumnLayout>
			</SpaceBetween>
		</div>
	);
};

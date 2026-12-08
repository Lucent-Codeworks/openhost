import { Link } from "@tanstack/react-router";
import { ChevronDown, LayoutGrid, Star } from "lucide-react";
import { useState } from "react";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import { cn } from "~/lib/utils";
import type { SingleNavItem } from "../layouts/side";
import { groupNavItems, useConsoleMenu } from "./console-menu";
import { useFavorites } from "./favorites";
import { topBarButton } from "./top-bar-styles";

const ServiceLink = ({
	item,
	isFavorite,
	onToggleFavorite,
	onNavigate,
}: {
	item: SingleNavItem;
	isFavorite: boolean;
	onToggleFavorite: () => void;
	onNavigate: () => void;
}) => (
	<li className="group/item flex items-center rounded-sm hover:bg-accent">
		<Link
			to={item.url}
			onClick={onNavigate}
			className="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1 text-sm group-hover/item:text-accent-foreground"
		>
			{item.icon && (
				<item.icon className="size-4 shrink-0 text-muted-foreground" />
			)}
			<span className="truncate">{item.title}</span>
		</Link>
		<button
			type="button"
			onClick={onToggleFavorite}
			aria-pressed={isFavorite}
			aria-label={
				isFavorite
					? `Remove ${item.title} from favorites`
					: `Add ${item.title} to favorites`
			}
			className={cn(
				"mr-1 rounded-sm p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
				!isFavorite &&
					"pointer-fine:opacity-0 pointer-fine:group-hover/item:opacity-100",
			)}
		>
			<Star
				className={cn("size-3.5", isFavorite && "fill-warning text-warning")}
			/>
		</button>
	</li>
);

export const ServicesMenu = () => {
	const [open, setOpen] = useState(false);
	const { home, settings } = useConsoleMenu();
	const { favorites, toggle } = useFavorites();
	const groups = groupNavItems([...home, ...settings]);
	const allItems = groups.flatMap((group) => group.items);
	const favoriteItems = favorites
		.map((url) => allItems.find((item) => item.url === url))
		.filter((item): item is SingleNavItem => !!item);

	const renderItem = (item: SingleNavItem) => (
		<ServiceLink
			key={item.url}
			item={item}
			isFavorite={favorites.includes(item.url)}
			onToggleFavorite={() => toggle(item.url)}
			onNavigate={() => setOpen(false)}
		/>
	);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button type="button" className={topBarButton}>
					<LayoutGrid className="size-4" />
					<span className="hidden sm:inline">Services</span>
					<ChevronDown className="size-3.5 opacity-70" />
				</button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				sideOffset={6}
				className="max-h-[calc(100svh-4rem)] w-[min(46rem,calc(100vw-2rem))] overflow-y-auto p-4"
			>
				<div className="mb-4 border-b pb-3">
					<div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
						Favorites
					</div>
					{favoriteItems.length > 0 ? (
						<ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3">
							{favoriteItems.map(renderItem)}
						</ul>
					) : (
						<p className="px-1.5 text-sm text-muted-foreground">
							Star a page to pin it here and at the top of the side navigation.
						</p>
					)}
				</div>
				<div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 md:grid-cols-3">
					{groups.map((group) => (
						<div key={group.title}>
							<div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
								{group.title}
							</div>
							<ul className="flex flex-col">{group.items.map(renderItem)}</ul>
						</div>
					))}
				</div>
			</PopoverContent>
		</Popover>
	);
};

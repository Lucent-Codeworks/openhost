import { Link } from "@tanstack/react-router";
import { ChevronDown, LayoutGrid } from "lucide-react";
import { useState } from "react";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import { groupNavItems, useConsoleMenu } from "./console-menu";
import { topBarButton } from "./top-bar-styles";

export const ServicesMenu = () => {
	const [open, setOpen] = useState(false);
	const { home, settings } = useConsoleMenu();
	const groups = groupNavItems([...home, ...settings]);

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
				className="w-[min(46rem,calc(100vw-2rem))] p-4"
			>
				<div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 md:grid-cols-3">
					{groups.map((group) => (
						<div key={group.title}>
							<div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
								{group.title}
							</div>
							<ul className="flex flex-col">
								{group.items.map((item) => (
									<li key={item.url}>
										<Link
											to={item.url}
											onClick={() => setOpen(false)}
											className="flex items-center gap-2 rounded-sm px-1.5 py-1 text-sm hover:bg-accent hover:text-accent-foreground"
										>
											{item.icon && (
												<item.icon className="size-4 text-muted-foreground" />
											)}
											{item.title}
										</Link>
									</li>
								))}
							</ul>
						</div>
					))}
				</div>
			</PopoverContent>
		</Popover>
	);
};

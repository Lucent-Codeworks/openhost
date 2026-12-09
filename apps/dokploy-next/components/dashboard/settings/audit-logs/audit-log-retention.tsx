import { History, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/utils/api";

const FOREVER = "forever";
const PRESETS = [30, 90, 180, 365, 730];

const describe = (days: number | null) => {
	if (days === null) return "Forever";
	if (days % 365 === 0) {
		const years = days / 365;
		return `${years} ${years === 1 ? "year" : "years"}`;
	}
	return `${days} ${days === 1 ? "day" : "days"}`;
};

const toValue = (days: number | null) =>
	days === null ? FOREVER : String(days);
const fromValue = (value: string) => (value === FOREVER ? null : Number(value));

export const AuditLogRetention = () => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data } = api.auditLog.getRetention.useQuery();
	const { mutateAsync, isPending } = api.auditLog.updateRetention.useMutation();
	const [open, setOpen] = useState(false);
	const [selected, setSelected] = useState(FOREVER);

	const current = data?.retentionDays ?? null;
	const canEdit = !!permissions?.organization.update;
	const next = fromValue(selected);
	const options = PRESETS.includes(current ?? 0)
		? PRESETS
		: [...PRESETS, ...(current === null ? [] : [current])].sort(
				(a, b) => a - b,
			);

	const handleOpenChange = (value: boolean) => {
		if (value) setSelected(toValue(current));
		setOpen(value);
	};

	const handleSave = async () => {
		try {
			await mutateAsync({ retentionDays: next });
			await utils.auditLog.getRetention.invalidate();
			toast.success(`Audit log retention set to ${describe(next)}`);
			setOpen(false);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to update retention",
			);
		}
	};

	if (!data) return null;

	if (!canEdit) {
		return (
			<span className="flex items-center gap-1.5 text-sm text-muted-foreground">
				<History className="size-4" />
				Kept for {describe(current).toLowerCase()}
			</span>
		);
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogTrigger asChild>
				<Button variant="outline">
					<History className="size-4" />
					Retention: {describe(current)}
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Audit log retention</DialogTitle>
					<DialogDescription>
						How long to keep audit entries for this organization. Older entries
						are deleted by a cleanup that runs every night.
					</DialogDescription>
				</DialogHeader>
				<Select value={selected} onValueChange={setSelected}>
					<SelectTrigger>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={FOREVER}>Forever</SelectItem>
						{options.map((days) => (
							<SelectItem key={days} value={String(days)}>
								{describe(days)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{next !== null && (current === null || next < current) && (
					<p className="text-sm text-destructive">
						Entries older than {describe(next).toLowerCase()} will be
						permanently deleted at the next cleanup. Export them first if you
						need a copy.
					</p>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => setOpen(false)}>
						Cancel
					</Button>
					<Button onClick={handleSave} disabled={isPending || next === current}>
						{isPending && <Loader2 className="size-4 animate-spin" />}
						Save
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

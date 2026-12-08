import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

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
	const { mutateAsync, isPending, error, reset } =
		api.auditLog.updateRetention.useMutation();
	const [open, setOpen] = useState(false);
	const [selected, setSelected] = useState(FOREVER);

	const current = data?.retentionDays ?? null;
	const canEdit = !!permissions?.organization.update;
	const next = fromValue(selected);
	const presets = PRESETS.includes(current ?? 0)
		? PRESETS
		: [...PRESETS, ...(current === null ? [] : [current])].sort(
				(a, b) => a - b,
			);
	const options = [
		{ value: FOREVER, label: "Forever" },
		...presets.map((days) => ({ value: String(days), label: describe(days) })),
	];

	const openModal = () => {
		setSelected(toValue(current));
		reset();
		setOpen(true);
	};

	const handleSave = async () => {
		try {
			await mutateAsync({ retentionDays: next });
			await utils.auditLog.getRetention.invalidate();
			notify("success", {
				header: `Audit log retention set to ${describe(next).toLowerCase()}`,
			});
			setOpen(false);
		} catch {
			// The mutation error is shown in the modal.
		}
	};

	if (!data) return null;

	if (!canEdit) {
		return (
			<StatusIndicator type="info" iconAriaLabel="Retention">
				Kept for {describe(current).toLowerCase()}
			</StatusIndicator>
		);
	}

	return (
		<>
			<Button iconName="settings" onClick={openModal}>
				Retention: {describe(current).toLowerCase()}
			</Button>
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				header="Audit log retention"
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel="Save"
						onPrimary={() => void handleSave()}
						loading={isPending}
						disabled={next === current}
					/>
				}
			>
				<SpaceBetween size="l">
					<Box variant="p">
						How long to keep audit entries for this organization. Older entries
						are deleted by a cleanup that runs every night.
					</Box>
					{error && (
						<Alert type="error" header="Couldn't update retention">
							{error.message}
						</Alert>
					)}
					<FormField label="Keep entries for">
						<Select
							selectedOption={options.find((o) => o.value === selected) ?? null}
							onChange={({ detail }) =>
								setSelected(detail.selectedOption.value ?? FOREVER)
							}
							options={options}
						/>
					</FormField>
					{next !== null && (current === null || next < current) && (
						<Alert type="warning">
							Entries older than {describe(next).toLowerCase()} will be
							permanently deleted at the next cleanup. Export them first if you
							need a copy.
						</Alert>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};

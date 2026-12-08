import { scheduleJob } from "node-schedule";
import { pruneAuditLogs } from "../../services/audit-log";

export const AUDIT_LOG_RETENTION_JOB = "audit-log-retention";

export const initAuditLogRetentionJob = () => {
	scheduleJob(AUDIT_LOG_RETENTION_JOB, "30 3 * * *", async () => {
		try {
			const removed = await pruneAuditLogs();
			if (removed > 0) {
				console.log(`[audit-log] Retention removed ${removed} entries`);
			}
		} catch (error) {
			console.error("[audit-log] Retention cleanup failed:", error);
		}
	});
};

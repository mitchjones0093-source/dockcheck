import cron from "node-cron";
import {
  runOverdueDisputeSweep,
  runWeeklyRecoveryDigests,
} from "../lib/alerts/dispatcher";

const overdueCron = process.env.OVERDUE_CRON || "0 * * * *";
const weeklyCron = process.env.WEEKLY_DIGEST_CRON || "0 8 * * 1";

console.log("[DockCheck Worker] Starting automated supplier alert worker...");
console.log(`[DockCheck Worker] Overdue dispute sweep schedule: ${overdueCron}`);
console.log(`[DockCheck Worker] Weekly recovery digest schedule: ${weeklyCron}`);

cron.schedule(overdueCron, async () => {
  try {
    const result = await runOverdueDisputeSweep();
    if (result.nudged > 0) {
      console.log(
        `[DockCheck Worker] Overdue sweep complete: checked=${result.checked}, nudged=${result.nudged}`
      );
    }
  } catch (err) {
    console.error("[DockCheck Worker] Overdue dispute sweep failed:", err);
  }
});

cron.schedule(weeklyCron, async () => {
  try {
    const result = await runWeeklyRecoveryDigests();
    console.log(
      `[DockCheck Worker] Weekly digests dispatched: sent=${result.sent}`
    );
  } catch (err) {
    console.error("[DockCheck Worker] Weekly digest failed:", err);
  }
});

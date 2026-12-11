import cron from "node-cron";
import {
  runOverdueDisputeSweep,
  runWeeklyRecoveryDigests,
} from "../lib/alerts/dispatcher";
import { runLeadDripSweep } from "../lib/lead-magnet/drip";

const overdueCron = process.env.OVERDUE_CRON || "0 * * * *";
const weeklyCron = process.env.WEEKLY_DIGEST_CRON || "0 8 * * 1";
const leadDripCron = process.env.LEAD_DRIP_CRON || "*/15 * * * *";

console.log("[DockCheck Worker] Starting automated supplier alert & lead drip worker...");
console.log(`[DockCheck Worker] Overdue dispute sweep schedule: ${overdueCron}`);
console.log(`[DockCheck Worker] Weekly recovery digest schedule: ${weeklyCron}`);
console.log(`[DockCheck Worker] Lead magnet follow-up drip schedule: ${leadDripCron}`);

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

cron.schedule(leadDripCron, async () => {
  try {
    const result = await runLeadDripSweep();
    if (result.sentConcierge2h > 0 || result.sentDay2 > 0 || result.sentDay5 > 0) {
      console.log(
        `[DockCheck Worker] Lead drip sweep complete: checked=${result.checked}, concierge2h=${result.sentConcierge2h}, day2=${result.sentDay2}, day5=${result.sentDay5}, skippedConverted=${result.skippedConverted}`
      );
    }
  } catch (err) {
    console.error("[DockCheck Worker] Lead drip sweep failed:", err);
  }
});

import cron, { ScheduledTask } from 'node-cron';
import { runAutomatedReminderCycle } from '../services/reminderService';

let scheduledTask: ScheduledTask | null = null;

export function startReminderCron(): void {
  if (scheduledTask) return;

  // Run every 15 minutes to detect overdue invoices and dispatch configured reminders
  scheduledTask = cron.schedule('*/15 * * * *', async () => {
    try {
      const result = await runAutomatedReminderCycle();
      console.log(
        `[MaterialX Cron] Cycle complete (overdue=${result.overdueCount}, dispatched=${result.dispatched}, undelivered=${result.failed}, skipped=${result.skipped})`
      );
    } catch (err) {
      console.error('[MaterialX Cron] Reminder cycle error:', err);
    }
  });

  console.log('[MaterialX Cron] Automated overdue & WhatsApp reminder scheduler started (*/15 * * * *)');
}

export function stopReminderCron(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

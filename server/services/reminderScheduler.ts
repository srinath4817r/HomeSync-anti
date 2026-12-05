import db, { logAudit } from "../db/database.js";

let intervalId: NodeJS.Timeout | null = null;

export function startReminderScheduler(pollIntervalMs = 30000) {
  if (intervalId) return;

  console.log(`[Scheduler] Medicine reminder & escalation worker started (poll every ${pollIntervalMs / 1000}s).`);

  intervalId = setInterval(() => {
    processReminders().catch((err: any) => {
      console.error("[Scheduler] Error in reminder scheduler:", err.message);
    });
  }, pollIntervalMs);

  processReminders().catch((err: any) => {
    console.error("[Scheduler] Error in initial reminder check:", err.message);
  });
}

export function stopReminderScheduler() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    console.log("[Scheduler] Reminder worker stopped.");
  }
}

async function processReminders() {
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Deliver pending reminders
  const dueOccurrences = (await db
    .prepare(`
      SELECT mo.id, mo.subject_user_id, mo.scheduled_for, cp.family_id, cp.medicine_name, cp.dosage_info
      FROM medicine_occurrences mo
      JOIN care_plans cp ON cp.id = mo.schedule_id
      WHERE mo.status = 'scheduled'
        AND mo.scheduled_for <= ?
    `)
    .all(nowIso)) as any[];

  for (const occ of dueOccurrences) {
    await db.transaction(async () => {
      await db
        .prepare(`
          UPDATE medicine_occurrences
          SET status = 'delivered', reminder_delivered_at = ?
          WHERE id = ?
        `)
        .run(nowIso, occ.id);

      await db
        .prepare(`
          INSERT INTO notifications (user_id, family_id, title, body, type, link_url)
          VALUES (?, ?, ?, ?, 'reminder', '/care')
        `)
        .run(
          occ.subject_user_id,
          occ.family_id,
          `Time to take your medication: ${occ.medicine_name}`,
          `Dosage: ${occ.dosage_info}. Please remember to record when taken.`
        );
    })();
  }

  // 2. Escalation check
  const candidates = (await db
    .prepare(`
      SELECT mo.id, mo.subject_user_id, mo.reminder_delivered_at, cp.family_id, cp.medicine_name,
             cp.dosage_info, cp.escalation_after_minutes, u.name as subject_name
      FROM medicine_occurrences mo
      JOIN care_plans cp ON cp.id = mo.schedule_id
      JOIN users u ON u.id = mo.subject_user_id
      WHERE mo.status IN ('delivered', 'snoozed')
        AND mo.alert_acknowledged_at IS NULL
        AND mo.outcome IS NULL
        AND mo.reminder_delivered_at IS NOT NULL
    `)
    .all()) as any[];

  const nowMs = now.getTime();
  for (const esc of candidates) {
    const deliveredMs = new Date(esc.reminder_delivered_at).getTime();
    const escalateAfterMs = Number(esc.escalation_after_minutes || 30) * 60 * 1000;
    if (isNaN(deliveredMs) || deliveredMs + escalateAfterMs > nowMs) {
      continue;
    }

    const caregivers = (await db
      .prepare(`
        SELECT caregiver_user_id FROM caregiver_assignments
        WHERE family_id = ? AND subject_user_id = ?
      `)
      .all(esc.family_id, esc.subject_user_id)) as any[];

    await db.transaction(async () => {
      await db
        .prepare(`
          UPDATE medicine_occurrences
          SET status = 'escalated'
          WHERE id = ?
        `)
        .run(esc.id);

      await logAudit(esc.family_id, null, "MEDICINE_REMINDER_ESCALATED", "medicine_occurrence", esc.id, {
        medicine: esc.medicine_name,
        subject: esc.subject_name,
      });

      for (const cg of caregivers) {
        await db
          .prepare(`
            INSERT INTO notifications (user_id, family_id, title, body, type, link_url)
            VALUES (?, ?, ?, ?, 'escalation', '/care')
          `)
          .run(
            cg.caregiver_user_id,
            esc.family_id,
            `Caregiver Alert: ${esc.subject_name} has not taken ${esc.medicine_name}`,
            `Prescribed dosage: ${esc.dosage_info}. Scheduled delivery time has passed without acknowledgment.`
          );
      }
    })();
  }
}

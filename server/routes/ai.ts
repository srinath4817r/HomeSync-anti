import { Router } from "express";
import dotenv from "dotenv";
import db, { logAudit } from "../db/database.js";
import {
  authenticate,
  requireFamilyMember,
  AuthenticatedRequest,
} from "../middleware/auth.js";

dotenv.config();

const router = Router();

function getAiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const model = process.env.AI_MODEL_NAME?.trim() || "gemini-2.5-flash";
  return { apiKey, model };
}

interface HouseholdSnapshot {
  todayEvents: any[];
  pendingTasks: any[];
  unpurchasedGroceries: any[];
  carePlans: any[];
  unpaidBills: any[];
  members: any[];
}

async function runHouseholdEngineFallback(
  familyId: number,
  userId: number,
  userName: string,
  message: string,
  snapshot: HouseholdSnapshot
): Promise<{ reply: string; action: any }> {
  const q = message.toLowerCase();

  if (q.includes("grocer") || (q.includes("add ") && (q.includes("milk") || q.includes("bread") || q.includes("egg") || q.includes("list")))) {
    const cleaned = message
      .replace(/^(please\s+)?(add|put|buy)\s+/i, "")
      .replace(/\s+(to|on|in)\s+(the\s+)?(grocery|shopping)\s+list.*$/i, "")
      .trim();

    const itemName = cleaned && cleaned.length < 40 && !q.includes("groceries to list") ? cleaned : "Fresh Milk & Produce";
    const list = (await db.prepare("SELECT id FROM grocery_lists WHERE family_id = ? LIMIT 1").get(familyId)) as any;
    if (list) {
      const ins = await db
        .prepare(
          `INSERT INTO grocery_items (list_id, family_id, creator_user_id, name, quantity, unit, category, checked)
           VALUES (?, ?, ?, ?, 1, 'pcs', 'Produce', 0)`
        )
        .run(list.id, familyId, userId, itemName);
      await logAudit(familyId, userId, "AI_ACTION_GROCERY_ADDED", "grocery_item", Number(ins.lastInsertRowid), { name: itemName });
      return {
        reply: `Added **${itemName}** to your Shared Groceries list. You now have ${snapshot.unpurchasedGroceries.length + 1} pending items to pick up.`,
        action: { type: "add_grocery", id: ins.lastInsertRowid, name: itemName },
      };
    }
  }

  if (q.includes("chore") || q.includes("task") || q.includes("remind me to")) {
    const isGenericSample = q.includes("create saturday chore");
    const taskTitle = isGenericSample
      ? "Saturday Family Room & Kitchen Tidy"
      : message.replace(/^(create|add|schedule|make)\s+(a\s+)?/i, "").trim() || "Household Check-in";
    const ins = await db
      .prepare(
        `INSERT INTO tasks (family_id, creator_user_id, title, priority, category, status)
         VALUES (?, ?, ?, 'medium', 'Household', 'pending')`
      )
      .run(familyId, userId, taskTitle);
    await logAudit(familyId, userId, "AI_ACTION_TASK_ADDED", "task", Number(ins.lastInsertRowid), { title: taskTitle });
    return {
      reply: `Created task **"${taskTitle}"** in Chores & Tasks (${snapshot.pendingTasks.length + 1} pending total).`,
      action: { type: "add_task", id: ins.lastInsertRowid, title: taskTitle },
    };
  }

  if (q.includes("med") || q.includes("care") || q.includes("pill") || q.includes("dose")) {
    if (snapshot.carePlans.length === 0) {
      return {
        reply: "No active medicine care plans are scheduled right now. You can add prescriptions in **Care → Add Care Plan**.",
        action: null,
      };
    }
    const listText = snapshot.carePlans
      .map((c: any) => `• **${c.medicine_name}** (${c.dosage_info || "as prescribed"}) for ${c.subject_name}`)
      .join("\n");
    return {
      reply: `Here are the active household medicine plans:\n${listText}`,
      action: null,
    };
  }

  if (q.includes("bill") || q.includes("finance") || q.includes("pay")) {
    if (snapshot.unpaidBills.length === 0) {
      return { reply: "All household bills are currently settled with $0 unpaid.", action: null };
    }
    const total = snapshot.unpaidBills.reduce((sum: number, b: any) => sum + Number(b.amount || 0), 0);
    return {
      reply: `You have ${snapshot.unpaidBills.length} unpaid household bill(s) totaling **$${total.toLocaleString()}**.`,
      action: null,
    };
  }

  const parts: string[] = [
    `Hi **${userName}**, here is your live household summary:`,
    `• **Members Synced:** ${snapshot.members.length} active member(s)`,
    `• **Today's Events:** ${snapshot.todayEvents.length} scheduled`,
    `• **Pending Chores:** ${snapshot.pendingTasks.length}${snapshot.pendingTasks.length > 0 ? ` (Next: ${snapshot.pendingTasks[0].title})` : ""}`,
    `• **Groceries Needed:** ${snapshot.unpurchasedGroceries.length} item(s)`,
    `• **Active Medicine Plans:** ${snapshot.carePlans.length}`,
    `• **Unpaid Bills:** ${snapshot.unpaidBills.length}`,
  ];
  return { reply: parts.join("\n"), action: null };
}

// Check AI status
router.get("/status", (_req, res) => {
  const { apiKey, model } = getAiConfig();
  res.json({
    configured: Boolean(apiKey),
    model,
    fallbackReady: true,
  });
});

// Household AI Assistant with Gemini + Authorized Household Engine Fallback
router.post("/:familyId/assist", authenticate, requireFamilyMember, async (req: AuthenticatedRequest, res) => {
  const familyId = parseInt(req.params.familyId, 10);
  const userId = req.user!.id;
  const { message } = req.body;

  if (!message || typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "Message prompt is required." });
  }

  const todayPrefix = `${new Date().toISOString().split("T")[0]}%`;

  try {
    const todayEvents = await db
      .prepare(`
        SELECT id, title, starts_at, location_name
        FROM calendar_events
        WHERE family_id = ? AND starts_at LIKE ?
          AND (visibility = 'family' OR owner_user_id = ? OR assigned_to_user_id = ?)
      `)
      .all(familyId, todayPrefix, userId, userId);

    const pendingTasks = await db
      .prepare(`
        SELECT id, title, priority, due_date, category
        FROM tasks
        WHERE family_id = ? AND status = 'pending'
        LIMIT 15
      `)
      .all(familyId);

    const unpurchasedGroceries = await db
      .prepare(`
        SELECT id, name, quantity, unit, category
        FROM grocery_items
        WHERE family_id = ? AND checked = 0
        LIMIT 15
      `)
      .all(familyId);

    const carePlans = await db
      .prepare(`
        SELECT cp.medicine_name, cp.dosage_info, cp.scheduled_times, u.name as subject_name
        FROM care_plans cp
        JOIN users u ON u.id = cp.subject_user_id
        WHERE cp.family_id = ? AND cp.active = 1
      `)
      .all(familyId);

    const unpaidBills = await db
      .prepare(`
        SELECT title, amount, currency, due_date
        FROM bills
        WHERE family_id = ? AND status = 'unpaid'
      `)
      .all(familyId);

    const members = await db
      .prepare(`
        SELECT u.name, fm.role
        FROM family_memberships fm
        JOIN users u ON u.id = fm.user_id
        WHERE fm.family_id = ? AND fm.status = 'active'
      `)
      .all(familyId);

    const snapshot: HouseholdSnapshot = {
      todayEvents,
      pendingTasks,
      unpurchasedGroceries,
      carePlans,
      unpaidBills,
      members,
    };

    const { apiKey, model } = getAiConfig();

    if (apiKey) {
      const promptContext = `
You are the dedicated HomeSync Household AI Assistant for this household.
User Name: ${req.user!.name}
Today's Date: ${new Date().toISOString().split("T")[0]}

AUTHORIZED HOUSEHOLD DATA (STRICT SOURCE OF TRUTH):
- Members: ${JSON.stringify(members)}
- Today's Events: ${JSON.stringify(todayEvents)}
- Pending Household Chores & Tasks: ${JSON.stringify(pendingTasks)}
- Unpurchased Grocery List: ${JSON.stringify(unpurchasedGroceries)}
- Medicine Schedules: ${JSON.stringify(carePlans)}
- Unpaid Household Bills: ${JSON.stringify(unpaidBills)}

STRICT OPERATIONAL RULES:
1. STRICT IN-APP FOCUS: Answer ONLY about this household's schedules, tasks, groceries, medicines, chores, and members.
2. SPEED & CONCISENESS: Keep answers direct, rapid, helpful, and concise.
3. ACTION PROPOSALS: If the user wants to add groceries, tasks, or calendar events, include:
ACTION_JSON:
{
  "action": "add_grocery" | "add_task" | "add_event" | "none",
  "data": { ... }
}
For add_grocery: {"name": string, "quantity": number, "unit": string, "category": string}
For add_task: {"title": string, "priority": "low"|"medium"|"high"|"urgent", "category": string}
For add_event: {"title": string, "startsAt": ISOString}

User Query: "${message}"
`;

      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const geminiRes = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptContext }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 800 },
          }),
        });

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          const replyText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || "";

          if (replyText) {
            let executedAction = null;
            const actionMatch = replyText.match(/ACTION_JSON:\s*(\{[\s\S]*?\})/);
            if (actionMatch) {
              try {
                const actionObj = JSON.parse(actionMatch[1]);
                if (actionObj.action === "add_grocery" && actionObj.data?.name) {
                  const list = (await db.prepare("SELECT id FROM grocery_lists WHERE family_id = ? LIMIT 1").get(familyId)) as any;
                  if (list) {
                    const ins = await db
                      .prepare(`
                        INSERT INTO grocery_items (list_id, family_id, creator_user_id, name, quantity, unit, category, checked)
                        VALUES (?, ?, ?, ?, ?, ?, ?, 0)
                      `)
                      .run(
                        list.id,
                        familyId,
                        userId,
                        actionObj.data.name,
                        parseFloat(actionObj.data.quantity) || 1,
                        actionObj.data.unit || "pcs",
                        actionObj.data.category || "Produce"
                      );
                    executedAction = { type: "add_grocery", id: ins.lastInsertRowid, name: actionObj.data.name };
                    await logAudit(familyId, userId, "AI_ACTION_GROCERY_ADDED", "grocery_item", Number(ins.lastInsertRowid), actionObj.data);
                  }
                } else if (actionObj.action === "add_task" && actionObj.data?.title) {
                  const ins = await db
                    .prepare(`
                      INSERT INTO tasks (family_id, creator_user_id, title, priority, category, status)
                      VALUES (?, ?, ?, ?, ?, 'pending')
                    `)
                    .run(
                      familyId,
                      userId,
                      actionObj.data.title,
                      actionObj.data.priority || "medium",
                      actionObj.data.category || "General"
                    );
                  executedAction = { type: "add_task", id: ins.lastInsertRowid, title: actionObj.data.title };
                  await logAudit(familyId, userId, "AI_ACTION_TASK_ADDED", "task", Number(ins.lastInsertRowid), actionObj.data);
                }
              } catch (parseErr) {
                console.warn("Failed to parse proposed AI action:", parseErr);
              }
            }

            const cleanText = replyText.replace(/ACTION_JSON:\s*\{[\s\S]*?\}/g, "").trim();
            return res.json({
              reply: cleanText,
              action: executedAction,
              engine: "gemini",
            });
          }
        } else {
          console.warn(`Gemini API returned ${geminiRes.status}; using authorized Household Engine fallback.`);
        }
      } catch (geminiErr: any) {
        console.warn("Gemini call unavailable, using authorized Household Engine fallback:", geminiErr.message);
      }
    }

    const fallbackResult = await runHouseholdEngineFallback(familyId, userId, req.user!.name, message, snapshot);
    return res.json({
      reply: fallbackResult.reply,
      action: fallbackResult.action,
      engine: "household-local",
    });
  } catch (err: any) {
    console.error("AI assistant error:", err);
    res.status(500).json({ error: "AI Assistant operation failed: " + err.message });
  }
});

export default router;

import { Router } from "express";
import db from "../db/database.js";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/auth.js";

const router = Router();

// Get current user notifications
router.get("/", authenticate, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;

  const notifications = await db
    .prepare(`
      SELECT * FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 50
    `)
    .all(userId);

  const unreadCount = (await db
    .prepare(`
      SELECT count(1) as count FROM notifications
      WHERE user_id = ? AND read_at IS NULL
    `)
    .get(userId)) as any;

  res.json({
    notifications,
    unreadCount: Number(unreadCount?.count || 0),
  });
});

// Mark single notification as read
router.patch("/:id/read", authenticate, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const id = parseInt(req.params.id, 10);

  await db
    .prepare(`
      UPDATE notifications
      SET read_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
    `)
    .run(id, userId);

  res.json({ message: "Notification marked as read." });
});

// Mark all as read
router.post("/read-all", authenticate, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;

  await db
    .prepare(`
      UPDATE notifications
      SET read_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND read_at IS NULL
    `)
    .run(userId);

  res.json({ message: "All notifications marked as read." });
});

export default router;

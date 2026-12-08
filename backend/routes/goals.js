
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

// GET only this user's goals
router.get("/", authenticateToken, (req, res) => {
  try {
    const goals = db.prepare(`
      SELECT * FROM goals
      WHERE user_id = ?
      ORDER BY id DESC
    `).all(req.user.id);

    res.json({
      success: true,
      goals,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// ADD a goal
router.post("/", authenticateToken, (req, res) => {
  try {
    const {
      name,
      target,
      saved = 0,
      deadline = "",
      color = "",
    } = req.body;

    if (
      !name ||
      !String(name).trim() ||
      !Number.isFinite(Number(target)) ||
      Number(target) <= 0 ||
      !Number.isFinite(Number(saved)) ||
      Number(saved) < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid goal name, target and saved amount are required",
      });
    }

    const result = db.prepare(`
      INSERT INTO goals (
        name, target, saved, deadline, color, user_id
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      String(name).trim(),
      Number(target),
      Number(saved),
      deadline,
      color,
      req.user.id
    );

    const goal = db.prepare(`
      SELECT * FROM goals
      WHERE id = ? AND user_id = ?
    `).get(result.lastInsertRowid, req.user.id);

    res.status(201).json({
      success: true,
      goal,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// UPDATE only this user's goal
router.put("/:id", authenticateToken, (req, res) => {
  try {
    const { name, target, saved, deadline, color } = req.body;

    const existingGoal = db.prepare(`
      SELECT * FROM goals
      WHERE id = ? AND user_id = ?
    `).get(req.params.id, req.user.id);

    if (!existingGoal) {
      return res.status(404).json({
        success: false,
        message: "Goal not found",
      });
    }

    const updatedName = name ?? existingGoal.name;
    const updatedTarget = target ?? existingGoal.target;
    const updatedSaved = saved ?? existingGoal.saved;
    const updatedDeadline = deadline ?? existingGoal.deadline;
    const updatedColor = color ?? existingGoal.color;

    if (
      !String(updatedName).trim() ||
      !Number.isFinite(Number(updatedTarget)) ||
      Number(updatedTarget) <= 0 ||
      !Number.isFinite(Number(updatedSaved)) ||
      Number(updatedSaved) < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid goal details",
      });
    }

    db.prepare(`
      UPDATE goals
      SET name = ?, target = ?, saved = ?, deadline = ?, color = ?
      WHERE id = ? AND user_id = ?
    `).run(
      String(updatedName).trim(),
      Number(updatedTarget),
      Number(updatedSaved),
      updatedDeadline,
      updatedColor,
      req.params.id,
      req.user.id
    );

    const goal = db.prepare(`
      SELECT * FROM goals
      WHERE id = ? AND user_id = ?
    `).get(req.params.id, req.user.id);

    res.json({
      success: true,
      goal,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// DELETE only this user's goal
router.delete("/:id", authenticateToken, (req, res) => {
  try {
    const result = db.prepare(`
      DELETE FROM goals
      WHERE id = ? AND user_id = ?
    `).run(req.params.id, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Goal not found",
      });
    }

    res.json({
      success: true,
      message: "Goal deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;

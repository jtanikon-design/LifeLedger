
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

function getGoalId(req, res) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({
      success: false,
      message: "Invalid goal ID.",
    });
    return null;
  }

  return id;
}

function validDate(value) {
  if (value === "" || value === null || value === undefined) {
    return true;
  }

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const parsed = new Date(value + "T00:00:00Z");

  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function validGoal(name, target, saved, deadline, color, category = "Savings") {
  return (
    typeof name === "string" &&
    name.trim().length > 0 &&
    name.trim().length <= 100 &&
    typeof target === "number" &&
    Number.isFinite(target) &&
    target > 0 &&
    typeof saved === "number" &&
    Number.isFinite(saved) &&
    saved >= 0 &&
    validDate(deadline) &&
    typeof color === "string" &&
    color.length <= 50 &&
    typeof category === "string" &&
    category.trim().length > 0 &&
    category.trim().length <= 50
  );
}

// GET only this user's goals
router.get("/", (req, res) => {
  try {
    const goals = db.prepare(`
      SELECT * FROM goals
      WHERE user_id = ?
      ORDER BY id DESC
    `).all(req.user.id);

    return res.json({
      success: true,
      goals,
    });
  } catch (error) {
    console.error("Fetch goals error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve goals.",
    });
  }
});

// ADD a goal
router.post("/", (req, res) => {
  try {
    const {
      name,
      category = "Savings",
      target,
      saved = 0,
      deadline = "",
      color = "",
    } = req.body || {};

    if (!validGoal(name, target, saved, deadline, color, category)) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid goal details.",
      });
    }

    const result = db.prepare(`
      INSERT INTO goals (
        name, category, target, saved, deadline, color, user_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      name.trim(),
      category.trim() || "Savings",
      target,
      saved,
      deadline,
      color,
      req.user.id
    );

    const goal = db.prepare(`
      SELECT * FROM goals
      WHERE id = ? AND user_id = ?
    `).get(result.lastInsertRowid, req.user.id);

    return res.status(201).json({
      success: true,
      message: "Goal added successfully",
      goal,
    });
  } catch (error) {
    console.error("Create goal error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create goal.",
    });
  }
});

// UPDATE only this user's goal
router.put("/:id", (req, res) => {
  try {
    const id = getGoalId(req, res);
    if (id === null) return;

    const existingGoal = db.prepare(`
      SELECT * FROM goals
      WHERE id = ? AND user_id = ?
    `).get(id, req.user.id);

    if (!existingGoal) {
      return res.status(404).json({
        success: false,
        message: "Goal not found.",
      });
    }

    const {
      name,
      category,
      target,
      saved,
      deadline,
      color,
    } = req.body || {};

    const updatedName = name ?? existingGoal.name;
    const updatedCategory = category ?? existingGoal.category ?? "Savings";
    const updatedTarget = target ?? existingGoal.target;
    const updatedSaved = saved ?? existingGoal.saved;
    const updatedDeadline = deadline ?? existingGoal.deadline;
    const updatedColor = color ?? existingGoal.color;

    if (
      !validGoal(
        updatedName,
        updatedTarget,
        updatedSaved,
        updatedDeadline,
        updatedColor,
        updatedCategory
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid goal details.",
      });
    }

    db.prepare(`
      UPDATE goals
      SET name = ?, category = ?, target = ?, saved = ?, deadline = ?, color = ?
      WHERE id = ? AND user_id = ?
    `).run(
      updatedName.trim(),
      updatedCategory.trim() || "Savings",
      updatedTarget,
      updatedSaved,
      updatedDeadline,
      updatedColor,
      id,
      req.user.id
    );

    const goal = db.prepare(`
      SELECT * FROM goals
      WHERE id = ? AND user_id = ?
    `).get(id, req.user.id);

    return res.json({
      success: true,
      message: "Goal updated successfully",
      goal,
    });
  } catch (error) {
    console.error("Update goal error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update goal.",
    });
  }
});

// DELETE only this user's goal
router.delete("/:id", (req, res) => {
  try {
    const id = getGoalId(req, res);
    if (id === null) return;

    const result = db.prepare(`
      DELETE FROM goals
      WHERE id = ? AND user_id = ?
    `).run(id, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Goal not found.",
      });
    }

    return res.json({
      success: true,
      message: "Goal deleted successfully",
    });
  } catch (error) {
    console.error("Delete goal error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete goal.",
    });
  }
});

module.exports = router;

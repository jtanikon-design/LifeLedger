const express = require("express");
const router = express.Router();

const Goal = require("../models/Goal");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

async function getGoalId(req, res) {
  const id = req.params.id;
  if (!id || id.length !== 24) {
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
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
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

router.get("/", async (req, res) => {
  try {
    const rawGoals = await Goal.find({ user_id: req.user.id }).sort({ _id: -1 }).lean();
    const goals = rawGoals.map((g) => ({ ...g, id: g._id.toString() }));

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

router.post("/", async (req, res) => {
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

    const created = await Goal.create({
      name: name.trim(),
      category: category.trim() || "Savings",
      target,
      saved,
      deadline,
      color: color || "#10d990",
      user_id: req.user.id,
    });

    const goal = created.toJSON();
    goal.id = goal._id.toString();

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

router.put("/:id", async (req, res) => {
  try {
    const id = await getGoalId(req, res);
    if (id === null) return;

    const existingGoal = await Goal.findOne({ _id: id, user_id: req.user.id }).lean();

    if (!existingGoal) {
      return res.status(404).json({
        success: false,
        message: "Goal not found.",
      });
    }

    const { name, category, target, saved, deadline, color } = req.body || {};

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

    const updated = await Goal.findOneAndUpdate(
      { _id: id, user_id: req.user.id },
      {
        name: updatedName.trim(),
        category: updatedCategory.trim() || "Savings",
        target: updatedTarget,
        saved: updatedSaved,
        deadline: updatedDeadline,
        color: updatedColor,
      },
      { new: true }
    );

    const goal = updated.toJSON();
    goal.id = goal._id.toString();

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

router.delete("/:id", async (req, res) => {
  try {
    const id = await getGoalId(req, res);
    if (id === null) return;

    const deleted = await Goal.findOneAndDelete({ _id: id, user_id: req.user.id });

    if (!deleted) {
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

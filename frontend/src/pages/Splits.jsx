import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  ArrowRight,
  CheckCircle2,
  Plus,
  Trash2,
  Sparkles,
  Receipt,
  UserPlus,
  Scale,
  Wallet,
  FolderPlus,
  X,
} from "lucide-react";

import API from "../services/api";
import { useFinance } from "../context/FinanceContext";
import AppShell from "../components/AppShell";
import ConfirmModal from "../components/ConfirmModal";

function getInitials(name) {
  const clean = String(name || "M").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function Splits() {
  const { formatCurrency, currency, showToast, reloadFinanceData } = useFinance();

  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState(null);
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [memberBalances, setMemberBalances] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [totalSharedSpend, setTotalSharedSpend] = useState(0);

  // Add Group form
  const [showNewGroupInput, setShowNewGroupInput] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Add Member form
  const [newMemberName, setNewMemberName] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  // Add Shared Expense form
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [paidByMemberId, setPaidByMemberId] = useState("");
  const [splitMemberIds, setSplitMemberIds] = useState([]);
  const [splitMode, setSplitMode] = useState("equal"); // "equal" | "exact"
  const [exactShares, setExactShares] = useState({});
  const [category, setCategory] = useState("Shared");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logPersonalShare, setLogPersonalShare] = useState(false);
  const [personalMemberId, setPersonalMemberId] = useState("");
  const [savingExpense, setSavingExpense] = useState(false);

  // Settlement & Delete states
  const [settlingKey, setSettlingKey] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const applySplitPayload = useCallback((data) => {
    const nextGroups = Array.isArray(data?.groups) ? data.groups : [];
    const nextMembers = Array.isArray(data?.members) ? data.members : [];
    setGroups(nextGroups);
    setActiveGroupId(data?.activeGroupId ?? nextGroups[0]?.id ?? null);
    setMembers(nextMembers);
    setExpenses(Array.isArray(data?.expenses) ? data.expenses : []);
    setMemberBalances(Array.isArray(data?.memberBalances) ? data.memberBalances : []);
    setSettlements(Array.isArray(data?.settlements) ? data.settlements : []);
    setTotalSharedSpend(Number(data?.totalSharedSpend) || 0);

    setPaidByMemberId((prev) => {
      if (prev && nextMembers.some((m) => String(m.id) === String(prev))) {
        return prev;
      }
      return nextMembers[0] ? String(nextMembers[0].id) : "";
    });

    setPersonalMemberId((prev) => {
      if (prev && nextMembers.some((m) => String(m.id) === String(prev))) {
        return prev;
      }
      return nextMembers[0] ? String(nextMembers[0].id) : "";
    });

    setSplitMemberIds((prev) => {
      const validIds = new Set(nextMembers.map((m) => m.id));
      const kept = prev.filter((id) => validIds.has(id));
      return kept.length > 0 ? kept : nextMembers.map((m) => m.id);
    });
  }, []);

  useEffect(() => {
    let active = true;
    API.get("/splits")
      .then((res) => {
        if (active && res.data?.success) {
          applySplitPayload(res.data);
        }
      })
      .catch((err) => {
        console.error("Could not load splits:", err);
        if (active) {
          showToast(
            err.response?.data?.message || "Could not load group splits.",
            "error"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applySplitPayload, showToast]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) || groups[0] || null,
    [groups, activeGroupId]
  );

  const handleSwitchGroup = async (groupId) => {
    if (groupId === activeGroupId) return;
    setExactShares({});
    setSplitMode("equal");
    setLoading(true);
    try {
      const res = await API.get(`/splits?groupId=${groupId}`);
      if (res.data?.success) {
        applySplitPayload(res.data);
      }
    } catch (err) {
      console.error("Could not switch split group:", err);
      showToast(
        err.response?.data?.message || "Could not load selected group.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim() || creatingGroup) return;

    setCreatingGroup(true);
    try {
      const res = await API.post("/splits/groups", {
        name: newGroupName.trim(),
      });
      if (res.data?.success) {
        applySplitPayload(res.data);
        setNewGroupName("");
        setShowNewGroupInput(false);
        setExactShares({});
        setSplitMode("equal");
        showToast("Group created.", "success");
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Unable to create group.",
        "error"
      );
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;

    setAddingMember(true);
    try {
      const res = await API.post("/splits/members", {
        name: newMemberName.trim(),
        groupId: activeGroupId,
      });
      if (res.data?.success) {
        applySplitPayload(res.data);
        setNewMemberName("");
        showToast("Group member added.", "success");
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Unable to add group member.",
        "error"
      );
    } finally {
      setAddingMember(false);
    }
  };

  const toggleSplitMember = (id) => {
    setSplitMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSwitchSplitMode = (nextMode) => {
    setSplitMode(nextMode);
    if (nextMode === "exact" && Number(amount) > 0 && splitMemberIds.length > 0) {
      const equalVal = Number((Number(amount) / splitMemberIds.length).toFixed(2));
      const seeded = {};
      splitMemberIds.forEach((id, idx) => {
        if (idx === splitMemberIds.length - 1) {
          const rest = Number(
            (Number(amount) - equalVal * (splitMemberIds.length - 1)).toFixed(2)
          );
          seeded[String(id)] = String(Math.max(0, rest));
        } else {
          seeded[String(id)] = String(equalVal);
        }
      });
      setExactShares(seeded);
    }
  };

  const exactSum = useMemo(() => {
    return splitMemberIds.reduce((sum, id) => {
      const val = Number(exactShares[String(id)] || 0);
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0);
  }, [splitMemberIds, exactShares]);

  const numericTotal = Number(amount) || 0;
  const exactDiff = Number((numericTotal - exactSum).toFixed(2));

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (
      !title.trim() ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      !paidByMemberId ||
      splitMemberIds.length === 0
    ) {
      showToast(
        "Enter a title, positive amount, payer, and at least one participant.",
        "error"
      );
      return;
    }

    if (splitMode === "exact" && Math.abs(exactDiff) > 0.05) {
      showToast(
        `Exact amounts must add up to ${formatCurrency(numericAmount)} (${
          exactDiff > 0
            ? `${formatCurrency(exactDiff)} left`
            : `${formatCurrency(Math.abs(exactDiff))} over`
        }).`,
        "error"
      );
      return;
    }

    const payloadShares =
      splitMode === "exact"
        ? splitMemberIds.reduce((acc, id) => {
            acc[String(id)] = Number(exactShares[String(id)] || 0);
            return acc;
          }, {})
        : null;

    setSavingExpense(true);
    try {
      const res = await API.post("/splits/expenses", {
        groupId: activeGroupId,
        title: title.trim(),
        amount: numericAmount,
        paidByMemberId: Number(paidByMemberId),
        splitMemberIds,
        splitMode,
        splitShares: payloadShares,
        category: category || "Shared",
        date,
        logPersonalShare,
        personalMemberId: personalMemberId ? Number(personalMemberId) : null,
      });

      if (res.data?.success) {
        applySplitPayload(res.data);
        setTitle("");
        setAmount("");
        setExactShares({});
        setSplitMode("equal");
        setLogPersonalShare(false);

        if (res.data.personalTransactionAdded) {
          await reloadFinanceData();
          showToast(
            "Shared expense logged & your share added to Transactions.",
            "success"
          );
        } else {
          showToast("Shared expense logged & balances updated.", "success");
        }
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Unable to log shared expense.",
        "error"
      );
    } finally {
      setSavingExpense(false);
    }
  };

  const handleMarkSettled = async (settlement) => {
    const key = `${settlement.fromMemberId}-${settlement.toMemberId}`;
    setSettlingKey(key);
    try {
      const res = await API.post("/splits/settle", {
        groupId: activeGroupId,
        fromMemberId: settlement.fromMemberId,
        toMemberId: settlement.toMemberId,
        amount: settlement.amount,
      });
      if (res.data?.success) {
        applySplitPayload(res.data);
        showToast(
          `Settled ${formatCurrency(settlement.amount)} from ${settlement.fromName} to ${settlement.toName}.`,
          "success"
        );
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Unable to record settlement.",
        "error"
      );
    } finally {
      setSettlingKey("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const url =
        pendingDelete.kind === "group"
          ? `/splits/groups/${pendingDelete.id}`
          : pendingDelete.kind === "member"
            ? `/splits/members/${pendingDelete.id}`
            : `/splits/expenses/${pendingDelete.id}`;

      const res = await API.delete(url);
      if (res.data?.success) {
        applySplitPayload(res.data);
        showToast(
          pendingDelete.kind === "group"
            ? "Group deleted."
            : pendingDelete.kind === "member"
              ? "Member removed."
              : "Shared expense deleted.",
          "success"
        );
      }
      setPendingDelete(null);
    } catch (err) {
      showToast(
        err.response?.data?.message || "Unable to delete item.",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  const perPersonPreview =
    numericTotal > 0 && splitMemberIds.length > 0
      ? numericTotal / splitMemberIds.length
      : 0;

  return (
    <AppShell
      activePage="Splits"
      title="Group Splits & Settlement"
      subtitle="Keep roommates, family, and trips in separate groups — split bills equally or by exact amounts."
    >
      {/* MULTI-GROUP SWITCHER BAR */}
      <section className="ll-split-groups-bar" aria-label="Split groups">
        <div className="ll-split-groups-tabs">
          {groups.map((grp) => {
            const isActive = grp.id === activeGroupId;
            return (
              <div
                key={grp.id}
                className={`ll-split-group-tab ${isActive ? "active" : ""}`}
              >
                <button
                  type="button"
                  className="ll-split-group-tab-btn"
                  onClick={() => handleSwitchGroup(grp.id)}
                >
                  <span>{grp.name}</span>
                  <small className="ll-tabular">{grp.memberCount}</small>
                </button>
                {groups.length > 1 && isActive && (
                  <button
                    type="button"
                    className="ll-split-group-del-btn"
                    title={`Delete ${grp.name} group`}
                    aria-label={`Delete ${grp.name} group`}
                    onClick={() =>
                      setPendingDelete({
                        kind: "group",
                        id: grp.id,
                        label: grp.name,
                      })
                    }
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {showNewGroupInput ? (
          <form className="ll-new-group-form" onSubmit={handleCreateGroup}>
            <input
              type="text"
              autoFocus
              placeholder="e.g. Weekend Trip, Roommates"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              maxLength={60}
              required
            />
            <button
              type="submit"
              className="bento-accent-btn compact"
              disabled={creatingGroup}
            >
              {creatingGroup ? "Creating..." : "Create"}
            </button>
            <button
              type="button"
              className="ll-smart-dismiss-btn"
              onClick={() => {
                setShowNewGroupInput(false);
                setNewGroupName("");
              }}
              aria-label="Cancel new group"
            >
              <X size={15} />
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="bento-tool-btn compact"
            onClick={() => setShowNewGroupInput(true)}
          >
            <FolderPlus size={15} /> New group
          </button>
        )}
      </section>

      {/* TOP KPI STRIP */}
      <section className="tek-stats-grid">
        <div className="tek-stat-card bento-3d-card bento-stagger-1">
          <div className="tek-stat-top">
            <span className="tek-stat-icon">
              <Wallet size={19} />
            </span>
            <span className="tek-stat-change">
              {(activeGroup?.name || "GROUP").toUpperCase()}
            </span>
          </div>
          <span className="tek-stat-label">TOTAL SHARED SPEND</span>
          <h2 className="ll-tabular">{formatCurrency(totalSharedSpend)}</h2>
          <div className="tek-stat-foot">
            Across {expenses.filter((e) => !e.isSettlement).length} shared bills
          </div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-2">
          <div className="tek-stat-top">
            <span className="tek-stat-icon income">
              <Users size={19} />
            </span>
            <span className="tek-stat-change">PARTICIPANTS</span>
          </div>
          <span className="tek-stat-label">GROUP MEMBERS</span>
          <h2 className="ll-tabular">{members.length}</h2>
          <div className="tek-stat-foot">
            In {activeGroup?.name || "this group"}
          </div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-3">
          <div className="tek-stat-top">
            <span className="tek-stat-icon expense">
              <Scale size={19} />
            </span>
            <span className="tek-stat-change">SETTLEMENTS</span>
          </div>
          <span className="tek-stat-label">TRANSFERS NEEDED</span>
          <h2 className="ll-tabular">{settlements.length}</h2>
          <div className="tek-stat-foot">
            {settlements.length === 0
              ? "Everyone is settled up"
              : "Fewest payments to clear all balances"}
          </div>
        </div>
      </section>

      <div className="bento-splits-grid">
        {/* LEFT COLUMN: SIMPLIFIED SETTLEMENT PLAN + GROUP MEMBERS */}
        <div className="bento-splits-col">
          {/* SIMPLIFIED SETTLEMENT PLAN */}
          <section className="bento-card bento-3d-card bento-stagger-4">
            <div className="bento-card-header">
              <div>
                <h3>Who pays whom</h3>
                <p className="bento-subtle-text">
                  The fewest transfers needed so everyone gets paid back.
                </p>
              </div>
              <span className="bento-algo-badge">
                <Sparkles size={13} /> Simplified
              </span>
            </div>

            {loading ? (
              <p className="bento-subtle-text">Calculating balances...</p>
            ) : settlements.length === 0 ? (
              <div className="bento-settled-box">
                <CheckCircle2 size={24} />
                <div>
                  <strong>All balances are settled!</strong>
                  <p>
                    {members.length < 2
                      ? "Add at least two group members and log a shared expense to compute splits."
                      : "No pending transfers needed right now."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="bento-settlement-list">
                {settlements.map((s) => {
                  const key = `${s.fromMemberId}-${s.toMemberId}`;
                  const isSettling = settlingKey === key;
                  return (
                    <div key={key} className="bento-settlement-row">
                      <div className="bento-settlement-parties">
                        <span
                          className="bento-mini-badge"
                          style={{
                            background: `${s.fromColor}26`,
                            color: s.fromColor,
                          }}
                        >
                          {getInitials(s.fromName)}
                        </span>
                        <div className="bento-settlement-names">
                          <strong>
                            {s.fromName}{" "}
                            <ArrowRight size={13} className="ll-inline-icon" />{" "}
                            {s.toName}
                          </strong>
                          <span className="ll-tabular">
                            Owes {formatCurrency(s.amount)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="bento-accent-btn compact"
                        onClick={() => handleMarkSettled(s)}
                        disabled={Boolean(settlingKey)}
                      >
                        <CheckCircle2 size={14} />
                        {isSettling ? "Settling..." : "Mark settled"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* GROUP MEMBERS & NET BALANCES */}
          <section className="bento-card bento-3d-card bento-stagger-5">
            <div className="bento-card-header">
              <div>
                <h3>Group members &amp; net balances</h3>
                <p className="bento-subtle-text">
                  Add people in &ldquo;{activeGroup?.name || "this group"}&rdquo;.
                </p>
              </div>
            </div>

            <form className="bento-add-member-form" onSubmit={handleAddMember}>
              <input
                type="text"
                placeholder="Add member name (e.g. Alex, Maya, Jordan)"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                maxLength={60}
                required
              />
              <button
                type="submit"
                className="bento-accent-btn"
                disabled={addingMember}
              >
                <UserPlus size={15} /> {addingMember ? "Adding..." : "Add"}
              </button>
            </form>

            {memberBalances.length === 0 ? (
              <p className="bento-subtle-text">
                No members in this group yet. Add yourself and a friend to get started.
              </p>
            ) : (
              <div className="bento-member-list">
                {memberBalances.map((m) => {
                  const statusClass =
                    m.netBalance > 0.01
                      ? "income"
                      : m.netBalance < -0.01
                        ? "expense"
                        : "neutral";
                  return (
                    <div key={m.id} className="bento-member-row">
                      <div className="bento-member-id">
                        <span
                          className="bento-mini-badge"
                          style={{
                            background: `${m.avatarColor}26`,
                            color: m.avatarColor,
                          }}
                        >
                          {getInitials(m.name)}
                        </span>
                        <strong>{m.name}</strong>
                      </div>

                      <div className="bento-member-right">
                        <span className={`bento-net-pill ll-tabular ${statusClass}`}>
                          {m.netBalance > 0.01
                            ? `Gets back ${formatCurrency(m.netBalance)}`
                            : m.netBalance < -0.01
                              ? `Owes ${formatCurrency(Math.abs(m.netBalance))}`
                              : "Settled"}
                        </span>

                        <button
                          type="button"
                          className="tek-delete-button"
                          aria-label={`Remove ${m.name}`}
                          title="Remove member"
                          onClick={() =>
                            setPendingDelete({
                              kind: "member",
                              id: m.id,
                              label: m.name,
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: LOG SHARED EXPENSE + SHARED HISTORY */}
        <div className="bento-splits-col">
          {/* LOG SHARED EXPENSE */}
          <section className="bento-card bento-3d-card bento-stagger-4">
            <div className="bento-card-header">
              <div>
                <h3>Log shared expense</h3>
                <p className="bento-subtle-text">
                  Split equally or enter exact amounts per person.
                </p>
              </div>
            </div>

            {members.length < 2 ? (
              <div className="bento-settled-box">
                <Users size={22} />
                <div>
                  <strong>Add at least 2 members first</strong>
                  <p>Once two or more people are in this group, you can split any shared bill here.</p>
                </div>
              </div>
            ) : (
              <form className="bento-split-form" onSubmit={handleCreateExpense}>
                <div className="bento-split-form-row">
                  <label>
                    <span>Description</span>
                    <input
                      type="text"
                      placeholder="e.g. Airbnb Villa, Dinner, Utilities"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    <span>Total Amount ({currency || "USD"})</span>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                  </label>
                </div>

                <div className="bento-split-form-row three">
                  <label>
                    <span>Paid by</span>
                    <select
                      value={paidByMemberId}
                      onChange={(e) => setPaidByMemberId(e.target.value)}
                      required
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    <span>Category</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {["Shared", "Housing", "Dining", "Groceries", "Travel", "Events", "Utilities"].map(
                        (cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        )
                      )}
                    </select>
                  </label>

                  <label>
                    <span>Date</span>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </label>
                </div>

                {/* SPLIT MODE TOGGLE */}
                <div className="ll-split-mode-row">
                  <div className="bento-range-tabs" role="group" aria-label="Split method">
                    <button
                      type="button"
                      className={splitMode === "equal" ? "active" : ""}
                      onClick={() => handleSwitchSplitMode("equal")}
                    >
                      Split equally
                    </button>
                    <button
                      type="button"
                      className={splitMode === "exact" ? "active" : ""}
                      onClick={() => handleSwitchSplitMode("exact")}
                    >
                      Exact amounts
                    </button>
                  </div>

                  {splitMode === "equal" && perPersonPreview > 0 && (
                    <strong className="ll-split-preview-amt ll-tabular">
                      {formatCurrency(perPersonPreview)} / person
                    </strong>
                  )}

                  {splitMode === "exact" && numericTotal > 0 && (
                    <strong
                      className={`ll-split-preview-amt ll-tabular ${
                        Math.abs(exactDiff) <= 0.05 ? "good" : "warn"
                      }`}
                    >
                      {Math.abs(exactDiff) <= 0.05
                        ? "Matches total"
                        : exactDiff > 0
                          ? `${formatCurrency(exactDiff)} left`
                          : `${formatCurrency(Math.abs(exactDiff))} over`}
                    </strong>
                  )}
                </div>

                <div className="bento-split-participants">
                  <div className="bento-split-participants-head">
                    <span>
                      Participants ({splitMemberIds.length} selected)
                    </span>
                  </div>

                  <div className="bento-chip-row">
                    {members.map((m) => {
                      const selected = splitMemberIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`bento-member-chip ${selected ? "selected" : ""}`}
                          onClick={() => toggleSplitMember(m.id)}
                        >
                          <span
                            className="bento-member-dot"
                            style={{ background: m.avatarColor }}
                          />
                          {m.name}
                        </button>
                      );
                    })}
                  </div>

                  {splitMode === "exact" && splitMemberIds.length > 0 && (
                    <div className="ll-exact-shares-grid">
                      {members
                        .filter((m) => splitMemberIds.includes(m.id))
                        .map((m) => (
                          <label key={m.id} className="ll-exact-share-field">
                            <span>{m.name}</span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0.00"
                              value={exactShares[String(m.id)] ?? ""}
                              onChange={(e) =>
                                setExactShares((prev) => ({
                                  ...prev,
                                  [String(m.id)]: e.target.value,
                                }))
                              }
                            />
                          </label>
                        ))}
                    </div>
                  )}
                </div>

                {/* OPTIONAL SYNC TO PERSONAL TRANSACTIONS */}
                <div className="ll-personal-sync-box">
                  <label className="bento-checkbox-row" style={{ marginTop: 0 }}>
                    <input
                      type="checkbox"
                      checked={logPersonalShare}
                      onChange={(e) => setLogPersonalShare(e.target.checked)}
                    />
                    <span>Also add my share to my personal Transactions</span>
                  </label>

                  {logPersonalShare && members.length > 0 && (
                    <label className="ll-personal-member-pick">
                      <span>Count share for:</span>
                      <select
                        value={personalMemberId}
                        onChange={(e) => setPersonalMemberId(e.target.value)}
                      >
                        {members
                          .filter((m) => splitMemberIds.includes(m.id))
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  className="tek-add-button tek-submit-button"
                  disabled={savingExpense}
                >
                  <Plus size={16} />
                  {savingExpense ? "Saving split..." : "Add shared expense"}
                </button>
              </form>
            )}
          </section>

          {/* SHARED EXPENSE HISTORY */}
          <section className="bento-card bento-3d-card bento-stagger-5">
            <div className="bento-card-header">
              <h3>Shared ledger</h3>
              <span className="tek-record-count">
                {expenses.length} ENTRIES
              </span>
            </div>

            {expenses.length === 0 ? (
              <div className="bento-empty-mini">
                <Receipt size={22} />
                <p>No shared bills recorded in this group yet.</p>
              </div>
            ) : (
              <div className="bento-shared-history">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className={`bento-shared-item ${exp.isSettlement ? "is-settlement" : ""}`}
                  >
                    <div className="bento-shared-main">
                      <strong>{exp.title}</strong>
                      <span>
                        {exp.isSettlement
                          ? `Recorded settlement · ${exp.date}`
                          : `Paid by ${exp.paidByName} · ${
                              exp.splitMode === "exact" ? "Custom split" : "Equal split"
                            } (${exp.splitMemberNames.join(", ")}) · ${exp.date}`}
                      </span>
                    </div>

                    <div className="bento-shared-right">
                      <strong className="ll-tabular">
                        {formatCurrency(exp.amount)}
                      </strong>
                      <button
                        type="button"
                        className="tek-delete-button"
                        aria-label={`Delete ${exp.title}`}
                        title="Delete entry"
                        onClick={() =>
                          setPendingDelete({
                            kind: "expense",
                            id: exp.id,
                            label: exp.title,
                          })
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === "group"
            ? "Delete Split Group"
            : pendingDelete?.kind === "member"
              ? "Remove Group Member"
              : "Delete Shared Entry"
        }
        message={
          pendingDelete?.kind === "group"
            ? `Delete the "${pendingDelete.label}" group and all its members and shared bills?`
            : pendingDelete?.kind === "member"
              ? `Remove "${pendingDelete.label}" from this group? Any bills paid by them will also be removed.`
              : `Permanently delete "${pendingDelete?.label || "this entry"}"?`
        }
        confirmLabel="Remove"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}

export default Splits;

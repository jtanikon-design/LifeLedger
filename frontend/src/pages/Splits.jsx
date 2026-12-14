import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useLanguage } from "../context/LanguageContext";
import { formatLocalizedDate, translateCategory } from "../utils/localeFormat";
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
  const { t, locale } = useLanguage();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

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
            err.response?.data?.message || tRef.current("splits.toasts.loadError"),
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
        err.response?.data?.message || t("splits.toasts.switchError"),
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
        showToast(t("splits.toasts.groupCreated"), "success");
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || t("splits.toasts.groupCreateError"),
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
        showToast(t("splits.toasts.memberAdded"), "success");
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || t("splits.toasts.memberAddError"),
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
      showToast(t("splits.toasts.expenseValidation"), "error");
      return;
    }

    if (splitMode === "exact" && Math.abs(exactDiff) > 0.05) {
      const diffLabel =
        exactDiff > 0
          ? t("splits.amountLeft", { amount: formatCurrency(exactDiff) })
          : t("splits.amountOver", { amount: formatCurrency(Math.abs(exactDiff)) });
      showToast(
        t("splits.toasts.exactMismatch", {
          total: formatCurrency(numericAmount),
          diff: diffLabel,
        }),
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
          showToast(t("splits.toasts.expenseLoggedSynced"), "success");
        } else {
          showToast(t("splits.toasts.expenseLogged"), "success");
        }
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || t("splits.toasts.expenseLogError"),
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
          t("splits.toasts.settledToast", {
            amount: formatCurrency(settlement.amount),
            from: settlement.fromName,
            to: settlement.toName,
          }),
          "success"
        );
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || t("splits.toasts.settleError"),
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
            ? t("splits.toasts.groupDeleted")
            : pendingDelete.kind === "member"
              ? t("splits.toasts.memberRemoved")
              : t("splits.toasts.expenseDeleted"),
          "success"
        );
      }
      setPendingDelete(null);
    } catch (err) {
      showToast(
        err.response?.data?.message || t("splits.toasts.deleteError"),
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

  const sharedBillsCount = expenses.filter((e) => !e.isSettlement).length;
  const activeGroupLabel = activeGroup?.name || t("splits.thisGroupFallback");

  return (
    <AppShell
      activePage="Splits"
      title={t("splits.pageTitle")}
      subtitle={t("splits.pageSubtitle")}
    >
      {/* MULTI-GROUP SWITCHER BAR */}
      <section
        className="ll-split-groups-bar"
        aria-label={t("splits.groupsAriaLabel")}
      >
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
                    title={t("splits.deleteGroupAria", { name: grp.name })}
                    aria-label={t("splits.deleteGroupAria", { name: grp.name })}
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
              placeholder={t("splits.newGroupPlaceholder")}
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
              {creatingGroup ? t("splits.creating") : t("common.create")}
            </button>
            <button
              type="button"
              className="ll-smart-dismiss-btn"
              onClick={() => {
                setShowNewGroupInput(false);
                setNewGroupName("");
              }}
              aria-label={t("splits.cancelNewGroupAria")}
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
            <FolderPlus size={15} /> {t("splits.addGroup")}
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
              {activeGroup?.name
                ? activeGroup.name
                : t("splits.groupBadgeFallback")}
            </span>
          </div>
          <span className="tek-stat-label">{t("splits.totalSharedSpend")}</span>
          <h2 className="ll-tabular">{formatCurrency(totalSharedSpend)}</h2>
          <div className="tek-stat-foot">
            {sharedBillsCount === 1
              ? t("splits.acrossSharedBillSingular")
              : t("splits.acrossSharedBills", { count: sharedBillsCount })}
          </div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-2">
          <div className="tek-stat-top">
            <span className="tek-stat-icon income">
              <Users size={19} />
            </span>
            <span className="tek-stat-change">
              {t("splits.participantsBadge")}
            </span>
          </div>
          <span className="tek-stat-label">{t("splits.groupMembersLabel")}</span>
          <h2 className="ll-tabular">{members.length}</h2>
          <div className="tek-stat-foot">
            {t("splits.inGroup", { group: activeGroupLabel })}
          </div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-3">
          <div className="tek-stat-top">
            <span className="tek-stat-icon expense">
              <Scale size={19} />
            </span>
            <span className="tek-stat-change">
              {t("splits.settlementsBadge")}
            </span>
          </div>
          <span className="tek-stat-label">
            {t("splits.transfersNeededLabel")}
          </span>
          <h2 className="ll-tabular">{settlements.length}</h2>
          <div className="tek-stat-foot">
            {settlements.length === 0
              ? t("splits.allSettled")
              : t("splits.fewestPayments")}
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
                <h3>{t("splits.whoPaysWhom")}</h3>
                <p className="bento-subtle-text">
                  {t("splits.whoPaysWhomDesc")}
                </p>
              </div>
              <span className="bento-algo-badge">
                <Sparkles size={13} /> {t("splits.simplifiedBadge")}
              </span>
            </div>

            {loading ? (
              <p className="bento-subtle-text">
                {t("splits.calculatingBalances")}
              </p>
            ) : settlements.length === 0 ? (
              <div className="bento-settled-box">
                <CheckCircle2 size={24} />
                <div>
                  <strong>{t("splits.allBalancesSettledTitle")}</strong>
                  <p>
                    {members.length < 2
                      ? t("splits.needTwoMembersForSplits")
                      : t("splits.noPendingTransfers")}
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
                            {t("splits.owesAmount", {
                              amount: formatCurrency(s.amount),
                            })}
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
                        {isSettling ? t("splits.settling") : t("splits.markSettled")}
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
                <h3>{t("splits.membersBalancesTitle")}</h3>
                <p className="bento-subtle-text">
                  {t("splits.addPeopleInGroup", { group: activeGroupLabel })}
                </p>
              </div>
            </div>

            <form className="bento-add-member-form" onSubmit={handleAddMember}>
              <input
                type="text"
                placeholder={t("splits.memberInputPlaceholder")}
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
                <UserPlus size={15} />{" "}
                {addingMember ? t("splits.adding") : t("common.add")}
              </button>
            </form>

            {memberBalances.length === 0 ? (
              <p className="bento-subtle-text">{t("splits.noMembersYet")}</p>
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
                            ? t("splits.getsBackAmount", {
                                amount: formatCurrency(m.netBalance),
                              })
                            : m.netBalance < -0.01
                              ? t("splits.owesAmount", {
                                  amount: formatCurrency(Math.abs(m.netBalance)),
                                })
                              : t("splits.settledPill")}
                        </span>

                        <button
                          type="button"
                          className="tek-delete-button"
                          aria-label={t("splits.removeMemberAria", { name: m.name })}
                          title={t("splits.removeMember")}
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
                <h3>{t("splits.logSharedExpenseTitle")}</h3>
                <p className="bento-subtle-text">
                  {t("splits.logSharedExpenseDesc")}
                </p>
              </div>
            </div>

            {members.length < 2 ? (
              <div className="bento-settled-box">
                <Users size={22} />
                <div>
                  <strong>{t("splits.addTwoMembersFirstTitle")}</strong>
                  <p>{t("splits.addTwoMembersFirstDesc")}</p>
                </div>
              </div>
            ) : (
              <form className="bento-split-form" onSubmit={handleCreateExpense}>
                <div className="bento-split-form-row">
                  <label>
                    <span>{t("splits.descriptionLabel")}</span>
                    <input
                      type="text"
                      placeholder={t("splits.descriptionPlaceholder")}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    <span>
                      {t("splits.totalAmountLabel", {
                        currency: currency || "USD",
                      })}
                    </span>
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
                    <span>{t("splits.paidBy")}</span>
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
                    <span>{t("splits.categoryLabel")}</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {[
                        "Shared",
                        "Housing",
                        "Dining",
                        "Groceries",
                        "Travel",
                        "Events",
                        "Utilities",
                      ].map((cat) => (
                        <option key={cat} value={cat}>
                          {translateCategory(cat, t)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    <span>{t("splits.dateLabel")}</span>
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
                  <div
                    className="bento-range-tabs"
                    role="group"
                    aria-label={t("splits.splitMethodAria")}
                  >
                    <button
                      type="button"
                      className={splitMode === "equal" ? "active" : ""}
                      onClick={() => handleSwitchSplitMode("equal")}
                    >
                      {t("splits.splitEqually")}
                    </button>
                    <button
                      type="button"
                      className={splitMode === "exact" ? "active" : ""}
                      onClick={() => handleSwitchSplitMode("exact")}
                    >
                      {t("splits.exactSplit")}
                    </button>
                  </div>

                  {splitMode === "equal" && perPersonPreview > 0 && (
                    <strong className="ll-split-preview-amt ll-tabular">
                      {t("splits.perPerson", {
                        amount: formatCurrency(perPersonPreview),
                      })}
                    </strong>
                  )}

                  {splitMode === "exact" && numericTotal > 0 && (
                    <strong
                      className={`ll-split-preview-amt ll-tabular ${
                        Math.abs(exactDiff) <= 0.05 ? "good" : "warn"
                      }`}
                    >
                      {Math.abs(exactDiff) <= 0.05
                        ? t("splits.matchesTotal")
                        : exactDiff > 0
                          ? t("splits.amountLeft", {
                              amount: formatCurrency(exactDiff),
                            })
                          : t("splits.amountOver", {
                              amount: formatCurrency(Math.abs(exactDiff)),
                            })}
                    </strong>
                  )}
                </div>

                <div className="bento-split-participants">
                  <div className="bento-split-participants-head">
                    <span>
                      {t("splits.participantsSelected", {
                        count: splitMemberIds.length,
                      })}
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
                    <span>{t("splits.syncShareLabel")}</span>
                  </label>

                  {logPersonalShare && members.length > 0 && (
                    <label className="ll-personal-member-pick">
                      <span>{t("splits.countShareFor")}</span>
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
                  {savingExpense
                    ? t("splits.savingSplit")
                    : t("splits.addExpense")}
                </button>
              </form>
            )}
          </section>

          {/* SHARED EXPENSE HISTORY */}
          <section className="bento-card bento-3d-card bento-stagger-5">
            <div className="bento-card-header">
              <h3>{t("splits.sharedLedgerTitle")}</h3>
              <span className="tek-record-count">
                {expenses.length === 1
                  ? t("splits.entriesCountSingular")
                  : t("splits.entriesCount", { count: expenses.length })}
              </span>
            </div>

            {expenses.length === 0 ? (
              <div className="bento-empty-mini">
                <Receipt size={22} />
                <p>{t("splits.noSharedBills")}</p>
              </div>
            ) : (
              <div className="bento-shared-history">
                {expenses.map((exp) => {
                  const formattedExpDate =
                    formatLocalizedDate(exp.date, locale) || exp.date;
                  return (
                    <div
                      key={exp.id}
                      className={`bento-shared-item ${exp.isSettlement ? "is-settlement" : ""}`}
                    >
                      <div className="bento-shared-main">
                        <strong>{exp.title}</strong>
                        <span>
                          {exp.isSettlement
                            ? t("splits.recordedSettlementMeta", {
                                date: formattedExpDate,
                              })
                            : t("splits.sharedExpenseMeta", {
                                payer: exp.paidByName,
                                mode:
                                  exp.splitMode === "exact"
                                    ? t("splits.customSplitTag")
                                    : t("splits.equalSplitTag"),
                                members: exp.splitMemberNames.join(", "),
                                date: formattedExpDate,
                              })}
                        </span>
                      </div>

                      <div className="bento-shared-right">
                        <strong className="ll-tabular">
                          {formatCurrency(exp.amount)}
                        </strong>
                        <button
                          type="button"
                          className="tek-delete-button"
                          aria-label={t("splits.deleteEntryAria", {
                            title: exp.title,
                          })}
                          title={t("splits.deleteEntryTitle")}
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
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === "group"
            ? t("splits.confirmDeleteGroupTitleFull")
            : pendingDelete?.kind === "member"
              ? t("splits.confirmRemoveMemberTitle")
              : t("splits.confirmDeleteEntryTitle")
        }
        message={
          pendingDelete?.kind === "group"
            ? t("splits.confirmDeleteGroupMsgFull", {
                name: pendingDelete.label,
              })
            : pendingDelete?.kind === "member"
              ? t("splits.confirmRemoveMemberMsg", {
                  name: pendingDelete.label,
                })
              : t("splits.confirmDeleteEntryMsg", {
                  title: pendingDelete?.label || t("splits.thisEntryFallback"),
                })
        }
        confirmLabel={t("splits.removeConfirm")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}

export default Splits;

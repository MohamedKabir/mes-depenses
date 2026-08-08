/* ============ STORAGE ============ */
const STORE_CAT = "md_categories";
const STORE_EXP = "md_expenses";

function loadCategories() {
  const raw = localStorage.getItem(STORE_CAT);
  if (raw) return JSON.parse(raw);
  const defaults = [
    { id: uid(), name: "Alimentation", budget: 0 },
    { id: uid(), name: "Transport", budget: 0 },
  ];
  saveCategories(defaults);
  return defaults;
}
function saveCategories(list) {
  localStorage.setItem(STORE_CAT, JSON.stringify(list));
}
function loadExpenses() {
  const raw = localStorage.getItem(STORE_EXP);
  return raw ? JSON.parse(raw) : [];
}
function saveExpenses(list) {
  localStorage.setItem(STORE_EXP, JSON.stringify(list));
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

let categories = loadCategories();
let expenses = loadExpenses();

/* ============ STATE ============ */
const today = new Date();
let selectedMonth = ymKey(today); // "2026-08"

function ymKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function fmtMoney(n) {
  return Math.round(n).toLocaleString("fr-FR") + " F";
}
function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

/* ISO week helpers: returns {start,end} Date for the week containing `date` (Mon-Sun) */
function weekRange(date) {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; // Monday=0
  const start = new Date(d);
  start.setDate(d.getDate() - day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

/* ============ QUERIES ============ */
function expensesForMonth(key) {
  return expenses.filter((e) => e.date.slice(0, 7) === key);
}
function categoryById(id) {
  return categories.find((c) => c.id === id);
}
function categorySpentInMonth(catId, key) {
  return expensesForMonth(key)
    .filter((e) => e.categoryId === catId)
    .reduce((s, e) => s + e.amount, 0);
}
function totalBudget() {
  return categories.reduce((s, c) => s + (Number(c.budget) || 0), 0);
}

/* ============ RENDER: HEADER ============ */
function renderHeader() {
  document.getElementById("periodLabel").textContent = monthLabel(selectedMonth);
  document.getElementById("monthInput").value = selectedMonth;
}

/* ============ RENDER: DASHBOARD ============ */
function renderDashboard() {
  const monthExpenses = expensesForMonth(selectedMonth);
  const monthTotal = monthExpenses.reduce((s, e) => s + e.amount, 0);
  const budget = totalBudget();
  const remaining = budget - monthTotal;

  document.getElementById("heroAmount").textContent = fmtMoney(remaining >= 0 ? remaining : 0);
  document.getElementById("heroSub").textContent =
    budget > 0
      ? `restant sur ${fmtMoney(budget)} budgétisé — ${fmtMoney(monthTotal)} dépensé`
      : `${fmtMoney(monthTotal)} dépensé — aucun budget global défini`;
  const pct = budget > 0 ? Math.min(100, (monthTotal / budget) * 100) : monthTotal > 0 ? 100 : 0;
  const bar = document.getElementById("heroBarFill");
  bar.style.width = pct + "%";
  bar.style.background = monthTotal > budget && budget > 0 ? "var(--red)" : "var(--gold)";

  // Week total (real current week, independent of selected month)
  const { start, end } = weekRange(today);
  const weekTotal = expenses
    .filter((e) => {
      const d = new Date(e.date + "T12:00:00");
      return d >= start && d <= end;
    })
    .reduce((s, e) => s + e.amount, 0);
  document.getElementById("weekTotal").textContent = fmtMoney(weekTotal);
  document.getElementById("monthTotal").textContent = fmtMoney(monthTotal);

  // Alert banner: any category over budget or non-budgeted spending this month
  const overBudgetCats = categories.filter((c) => c.budget > 0 && categorySpentInMonth(c.id, selectedMonth) > c.budget);
  const nonBudgetedSpent = monthExpenses.filter((e) => {
    const c = categoryById(e.categoryId);
    return !c || !c.budget || c.budget <= 0;
  });
  const banner = document.getElementById("alertBanner");
  if (overBudgetCats.length || nonBudgetedSpent.length) {
    let msg = [];
    if (overBudgetCats.length) msg.push(`Budget dépassé : ${overBudgetCats.map((c) => c.name).join(", ")}.`);
    if (nonBudgetedSpent.length) msg.push(`${nonBudgetedSpent.length} dépense(s) non budgétisée(s) ce mois.`);
    banner.textContent = "⚠ " + msg.join(" ");
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }

  renderCategoryRings();
  renderExpenseList(document.getElementById("recentList"), [...monthExpenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6));
}

function ringColor(pct, hasBudget) {
  if (!hasBudget) return "var(--text-muted)";
  if (pct >= 100) return "var(--red)";
  if (pct >= 75) return "var(--gold)";
  return "var(--green)";
}

function renderCategoryRings() {
  const wrap = document.getElementById("categoryRings");
  wrap.innerHTML = "";
  if (!categories.length) {
    wrap.innerHTML = `<div class="empty-state">Ajoute une catégorie dans l'onglet Budgets.</div>`;
    return;
  }
  categories.forEach((c) => {
    const spent = categorySpentInMonth(c.id, selectedMonth);
    const hasBudget = c.budget > 0;
    const pct = hasBudget ? Math.min(999, Math.round((spent / c.budget) * 100)) : 0;
    const r = 30,
      circ = 2 * Math.PI * r;
    const fillPct = hasBudget ? Math.min(100, pct) : spent > 0 ? 100 : 0;
    const offset = circ - (fillPct / 100) * circ;
    const color = ringColor(pct, hasBudget);

    const card = document.createElement("div");
    card.className = "ring-card";
    card.innerHTML = `
      <div class="ring-wrap">
        <svg width="72" height="72" viewBox="0 0 72 72">
          <circle cx="36" cy="36" r="${r}" stroke="var(--border)" stroke-width="6" fill="none"/>
          <circle cx="36" cy="36" r="${r}" stroke="${color}" stroke-width="6" fill="none"
            stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
        </svg>
        <div class="ring-pct">${hasBudget ? pct + "%" : "—"}</div>
      </div>
      <p class="ring-label">${escapeHtml(c.name)}</p>
      <p class="ring-value">${fmtMoney(spent)}</p>
    `;
    wrap.appendChild(card);
  });
}

/* ============ RENDER: EXPENSE LISTS ============ */
function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

function renderExpenseList(container, list) {
  container.innerHTML = "";
  if (!list.length) {
    container.innerHTML = `<div class="empty-state">Aucune dépense enregistrée.</div>`;
    return;
  }
  list.forEach((e) => {
    const c = categoryById(e.categoryId);
    const catName = c ? c.name : "Sans catégorie";
    const isOver = c && c.budget > 0 && categorySpentInMonth(c.id, e.date.slice(0, 7)) > c.budget;
    const isNonBudget = !c || !c.budget || c.budget <= 0;
    const item = document.createElement("div");
    item.className = "expense-item";
    const initial = catName.charAt(0).toUpperCase();
    const tagColor = isNonBudget ? "var(--gold-soft)" : isOver ? "var(--red-soft)" : "var(--green-soft)";
    const tagText = isNonBudget ? "var(--gold)" : isOver ? "var(--red)" : "var(--green)";
    item.innerHTML = `
      <div class="expense-tag" style="background:${tagColor};color:${tagText}">${initial}</div>
      <div class="expense-info">
        <p class="expense-objet">${escapeHtml(e.objet)}</p>
        <p class="expense-meta">${catName} · ${formatDateFr(e.date)}</p>
        ${isNonBudget ? `<p class="expense-warn">Non budgétisée</p>` : isOver ? `<p class="expense-warn">Budget dépassé</p>` : ""}
      </div>
      <div class="expense-amount">${fmtMoney(e.amount)}</div>
    `;
    container.appendChild(item);
  });
}

function formatDateFr(iso) {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function renderAllExpenses() {
  const list = [...expensesForMonth(selectedMonth)].sort((a, b) => b.date.localeCompare(a.date));
  renderExpenseList(document.getElementById("allExpenseList"), list);
}

/* ============ RENDER: BUDGETS ============ */
function renderBudgets() {
  const wrap = document.getElementById("budgetList");
  wrap.innerHTML = "";
  if (!categories.length) {
    wrap.innerHTML = `<div class="empty-state">Aucune catégorie. Ajoute-en une pour commencer.</div>`;
    return;
  }
  categories.forEach((c) => {
    const spent = categorySpentInMonth(c.id, selectedMonth);
    const hasBudget = c.budget > 0;
    const pct = hasBudget ? Math.min(100, (spent / c.budget) * 100) : 0;
    const over = hasBudget && spent > c.budget;
    const item = document.createElement("div");
    item.className = "budget-item";
    item.innerHTML = `
      <div class="budget-item-top">
        <span class="budget-item-name">${escapeHtml(c.name)} ${!hasBudget ? '<span class="badge-nobudget">Non budgétisée</span>' : ""}</span>
        <button class="budget-item-del" data-id="${c.id}">Supprimer</button>
      </div>
      ${hasBudget ? `
        <div class="budget-bar"><div class="budget-bar-fill" style="width:${pct}%;background:${over ? "var(--red)" : "var(--gold)"}"></div></div>
        <div class="budget-item-nums"><span>${fmtMoney(spent)} dépensé</span><span>${fmtMoney(c.budget)} budget</span></div>
      ` : `<div class="budget-item-nums"><span>${fmtMoney(spent)} dépensé ce mois</span><span>—</span></div>`}
    `;
    wrap.appendChild(item);
  });
  wrap.querySelectorAll(".budget-item-del").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      const hasExpenses = expenses.some((e) => e.categoryId === id);
      if (hasExpenses && !confirm("Cette catégorie contient des dépenses. La supprimer quand même ? Les dépenses associées seront conservées mais marquées 'sans catégorie'.")) return;
      categories = categories.filter((c) => c.id !== id);
      saveCategories(categories);
      renderAll();
    });
  });
}

/* ============ RENDER: NON BUDGETISE ============ */
function renderUnbudgeted() {
  const monthExpenses = expensesForMonth(selectedMonth);
  const nonBudgeted = monthExpenses.filter((e) => {
    const c = categoryById(e.categoryId);
    return !c || !c.budget || c.budget <= 0;
  });
  const overBudget = monthExpenses.filter((e) => {
    const c = categoryById(e.categoryId);
    return c && c.budget > 0 && categorySpentInMonth(c.id, selectedMonth) > c.budget;
  });

  const summary = document.getElementById("unbudgetedSummary");
  summary.innerHTML = `
    <div class="stat-card">
      <p class="stat-label">Non budgétisé</p>
      <p class="stat-value">${fmtMoney(nonBudgeted.reduce((s, e) => s + e.amount, 0))}</p>
    </div>
    <div class="stat-card">
      <p class="stat-label">Dépassements</p>
      <p class="stat-value">${fmtMoney(overBudget.reduce((s, e) => s + e.amount, 0))}</p>
    </div>
  `;

  const combined = [...new Set([...nonBudgeted, ...overBudget])].sort((a, b) => b.date.localeCompare(a.date));
  renderExpenseList(document.getElementById("unbudgetedList"), combined);
}

/* ============ RENDER ALL ============ */
function renderAll() {
  renderHeader();
  renderDashboard();
  renderAllExpenses();
  renderBudgets();
  renderUnbudgeted();
  populateCategorySelect();
}

/* ============ NAVIGATION ============ */
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    document.getElementById("view-" + btn.dataset.view).classList.add("active");
  });
});

/* ============ MONTH PICKER ============ */
const monthInput = document.getElementById("monthInput");
document.getElementById("monthPicker").addEventListener("click", () => {
  if (monthInput.showPicker) {
    try { monthInput.showPicker(); } catch { monthInput.click(); }
  } else {
    monthInput.click();
  }
});
monthInput.addEventListener("change", () => {
  if (monthInput.value) {
    selectedMonth = monthInput.value;
    renderAll();
  }
});

/* ============ EXPENSE MODAL ============ */
const expenseModal = document.getElementById("expenseModal");
const expenseForm = document.getElementById("expenseForm");
const fAmount = document.getElementById("fAmount");
const fObjet = document.getElementById("fObjet");
const fDate = document.getElementById("fDate");
const fCategory = document.getElementById("fCategory");
const formAlert = document.getElementById("formAlert");

function populateCategorySelect() {
  fCategory.innerHTML = categories
    .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}${c.budget > 0 ? "" : " (non budgétisée)"}</option>`)
    .join("");
}

function openExpenseModal() {
  formAlert.classList.add("hidden");
  fAmount.value = "";
  fObjet.value = "";
  fDate.value = new Date().toISOString().slice(0, 10);
  populateCategorySelect();
  expenseModal.classList.remove("hidden");
  setTimeout(() => fAmount.focus(), 150);
}
function closeExpenseModal() {
  expenseModal.classList.add("hidden");
}
document.getElementById("fabAdd").addEventListener("click", openExpenseModal);
document.getElementById("cancelExpense").addEventListener("click", closeExpenseModal);
expenseModal.addEventListener("click", (e) => {
  if (e.target === expenseModal) closeExpenseModal();
});

let pendingExpense = null;

expenseForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = Number(fAmount.value);
  const objet = fObjet.value.trim();
  const date = fDate.value;
  const categoryId = fCategory.value;
  if (!amount || amount <= 0 || !objet || !date || !categoryId) return;

  const cat = categoryById(categoryId);
  const monthKey = date.slice(0, 7);
  const spentSoFar = categorySpentInMonth(categoryId, monthKey);

  const draft = { id: uid(), amount, objet, date, categoryId };

  if (!cat.budget || cat.budget <= 0) {
    pendingExpense = draft;
    showConfirm(
      "Catégorie non budgétisée",
      `« ${cat.name} » n'a pas de budget défini. Cette dépense de ${fmtMoney(amount)} sera comptabilisée comme non budgétisée.`
    );
    return;
  }
  if (spentSoFar + amount > cat.budget) {
    const depassement = spentSoFar + amount - cat.budget;
    pendingExpense = draft;
    showConfirm(
      "Dépassement de budget",
      `Le budget « ${cat.name} » est de ${fmtMoney(cat.budget)}. Déjà dépensé ce mois : ${fmtMoney(spentSoFar)}. Cette dépense entraîne un dépassement de ${fmtMoney(depassement)}.`
    );
    return;
  }

  commitExpense(draft);
});

function commitExpense(draft) {
  expenses.push(draft);
  saveExpenses(expenses);
  closeExpenseModal();
  closeConfirm();
  if (draft.date.slice(0, 7) !== selectedMonth) selectedMonth = draft.date.slice(0, 7);
  renderAll();
}

/* ============ CONFIRM MODAL ============ */
const confirmModal = document.getElementById("confirmModal");
function showConfirm(title, text) {
  document.getElementById("confirmTitle").textContent = title;
  document.getElementById("confirmText").textContent = text;
  confirmModal.classList.remove("hidden");
}
function closeConfirm() {
  confirmModal.classList.add("hidden");
  pendingExpense = null;
}
document.getElementById("confirmCancel").addEventListener("click", closeConfirm);
document.getElementById("confirmProceed").addEventListener("click", () => {
  if (pendingExpense) commitExpense(pendingExpense);
});

/* ============ CATEGORY MODAL ============ */
const categoryModal = document.getElementById("categoryModal");
const categoryForm = document.getElementById("categoryForm");
document.getElementById("addCategoryBtn").addEventListener("click", () => {
  document.getElementById("cName").value = "";
  document.getElementById("cBudget").value = "";
  categoryModal.classList.remove("hidden");
});
document.getElementById("cancelCategory").addEventListener("click", () => categoryModal.classList.add("hidden"));
categoryModal.addEventListener("click", (e) => {
  if (e.target === categoryModal) categoryModal.classList.add("hidden");
});
categoryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("cName").value.trim();
  const budget = Number(document.getElementById("cBudget").value) || 0;
  if (!name) return;
  categories.push({ id: uid(), name, budget });
  saveCategories(categories);
  categoryModal.classList.add("hidden");
  renderAll();
});

/* ============ SERVICE WORKER ============ */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

/* ============ INIT ============ */
renderAll();

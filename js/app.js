import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    deleteUser
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    onSnapshot,
    query,
    where,
    orderBy,
    setDoc,
    doc,
    updateDoc,
    deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase project configuration
const firebaseConfig = {
    apiKey: "AIzaSyCYlGK3IDq1CQIPrDnWS-nNbcALWM04ZJ4",
    authDomain: "finance-tracker-105b4.firebaseapp.com",
    databaseURL: "https://finance-tracker-105b4-default-rtdb.firebaseio.com",
    projectId: "finance-tracker-105b4",
    storageBucket: "finance-tracker-105b4.firebasestorage.app",
    messagingSenderId: "511410648684",
    appId: "1:511410648684:web:d6f74c3eea8ee0001a8a49",
    measurementId: "G-Y18E61Z1KC"
};

// Init Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// ---- DOM helpers ----
const qs = (sel) => document.querySelector(sel);
const qsa = (sel) => Array.from(document.querySelectorAll(sel));
const formatMoney = (n) =>
    (n ?? 0).toLocaleString(undefined, { style: "currency", currency: "USD" });
const formatDate = (d) => new Date(d).toLocaleDateString();

// Elements
const authContainer = qs("#auth-container");
const appContainer = qs("#app-container");
const loginForm = qs("#login-form");
const signupForm = qs("#signup-form");
const showSignupTab = qs("#show-signup-tab");
const showLoginTab = qs("#show-login-tab");
const googleBtn = qs("#google-signin-btn");
const userEmailDisplay = qs("#user-email-display");
const logoutBtn = qs("#logout-btn");
const sidebarLinks = qsa(".sidebar nav li");
const views = qsa(".view");
const mobileMenuBtn = qs("#mobile-menu-btn");
const mobileOverlay = qs("#mobile-menu-overlay");
const sidebar = qs(".sidebar");

// Dashboard
const totalBalanceEl = qs("#total-balance");
const monthIncomeEl = qs("#month-income");
const monthExpenseEl = qs("#month-expense");
const dashboardTxList = qs("#dashboard-tx-list");
const pageTitle = qs("#page-title");
const currentDateEl = qs("#current-date");

// Transactions
const txListFull = qs("#full-tx-list");
const txSearch = qs("#tx-search");
const txCategoryFilter = qs("#tx-filter-category");
const exportCsvBtn = qs("#export-csv-btn");

// Categories
const categoriesList = qs("#categories-list");
const addCategoryBtn = qs("#add-category-btn");
const categorySelect = qs("#t-category");

// Modal
const modal = qs("#transaction-modal");
const closeModalBtn = qs(".close-modal");
const addTxDashBtn = qs("#add-transaction-dash-btn");
const addTxViewBtn = qs("#add-transaction-view-btn");
const addTxSidebarBtn = qs("#add-transaction-sidebar-btn");
const txForm = qs("#transaction-form-modal");

// Analytics
const topCategoryEl = qs("#top-category");
const analyticsIncomeEl = qs("#analytics-income");
const analyticsExpenseEl = qs("#analytics-expense");
const savingRateEl = qs("#saving-rate");
const avgExpenseEl = qs("#avg-expense");
let incomeExpenseChart;
let categoryPieChart;
let balanceTrendChart;

// Settings
const settingsName = qs("#settings-name");
const settingsEmail = qs("#settings-email");
const updateProfileBtn = qs("#update-profile-btn");
const prefEmailNotif = qs("#pref-email-notif");
const deleteAccountBtn = qs("#delete-account-btn");

// State
let currentUser = null;
let transactions = [];
let categories = [];

const defaultCategories = [
    "Food",
    "Transport",
    "Salary",
    "Health",
    "Shopping",
    "Bills",
    "Entertainment",
    "Investment",
    "Other"
];

// ---- Auth UI handling ----
showSignupTab?.addEventListener("click", () => toggleAuthForm("signup"));
showLoginTab?.addEventListener("click", () => toggleAuthForm("login"));

function toggleAuthForm(view) {
    const isSignup = view === "signup";
    loginForm.classList.toggle("hidden", isSignup);
    signupForm.classList.toggle("hidden", !isSignup);
}

// ---- Auth actions ----
loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = qs("#login-email").value.trim();
    const pass = qs("#login-password").value;
    try {
        await signInWithEmailAndPassword(auth, email, pass);
    } catch (err) {
        alert(err.message);
    }
});

signupForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = qs("#signup-email").value.trim();
    const pass = qs("#signup-password").value;
    const confirm = qs("#signup-confirm-password").value;
    if (pass !== confirm) {
        alert("Passwords do not match.");
        return;
    }
    try {
        await createUserWithEmailAndPassword(auth, email, pass);
    } catch (err) {
        alert(err.message);
    }
});

googleBtn?.addEventListener("click", async () => {
    try {
        await signInWithPopup(auth, googleProvider);
    } catch (err) {
        alert(err.message);
    }
});

logoutBtn?.addEventListener("click", async () => {
    await signOut(auth);
});

// ---- Auth state ----
onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
        authContainer.classList.add("hidden");
        appContainer.classList.remove("hidden");
        userEmailDisplay.textContent = user.email || "";
        settingsEmail.value = user.email || "";
        pageTitle.textContent = `Welcome back, ${user.email?.split("@")[0] || "friend"}!`;
        currentDateEl.textContent = new Date().toLocaleDateString(undefined, {
            weekday: "long",
            month: "short",
            day: "numeric"
        });

        await ensureCategoriesSeeded(user);
        subscribeToCategories(user);
        subscribeToTransactions(user);
        loadProfile(user);
        loadPreferences(user);
    } else {
        appContainer.classList.add("hidden");
        authContainer.classList.remove("hidden");
        transactions = [];
        categories = [];
        renderAll();
    }
});

// ---- Firestore helpers ----
function userCollection(path) {
    return collection(db, "users", currentUser.uid, path);
}

async function ensureCategoriesSeeded(user) {
    const snap = await getDocs(collection(db, "users", user.uid, "categories"));
    if (snap.empty) {
        await Promise.all(
            defaultCategories.map((name) =>
                addDoc(collection(db, "users", user.uid, "categories"), {
                    name,
                    createdAt: Date.now()
                })
            )
        );
    }
}

function subscribeToCategories(user) {
    const q = query(
        collection(db, "users", user.uid, "categories"),
        orderBy("createdAt", "asc")
    );
    return onSnapshot(q, (snapshot) => {
        categories = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderCategories();
        renderCategorySelect();
    });
}

function subscribeToTransactions(user) {
    const q = query(
        collection(db, "users", user.uid, "transactions"),
        orderBy("date", "desc")
    );
    return onSnapshot(q, (snapshot) => {
        transactions = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderAll();
    });
}

async function loadProfile(user) {
    const snap = await getDocs(
        query(collection(db, "users", user.uid, "profile"))
    );
    if (!snap.empty) {
        const data = snap.docs[0].data();
        settingsName.value = data.name || "";
    }
}

async function loadPreferences(user) {
    const snap = await getDocs(
        query(collection(db, "users", user.uid, "preferences"))
    );
    if (!snap.empty) {
        const data = snap.docs[0].data();
        prefEmailNotif.checked = Boolean(data.emailNotif);
    }
}

// ---- UI rendering ----
function renderAll() {
    renderTransactions();
    renderDashboard();
    renderAnalytics();
}

function renderTransactions() {
    const search = txSearch.value.toLowerCase();
    const selectedCategory = txCategoryFilter.value;

    const filtered = transactions.filter((t) => {
        const matchesSearch =
            t.note?.toLowerCase().includes(search) ||
            t.category?.toLowerCase().includes(search);
        const matchesCat = selectedCategory === "all" || t.category === selectedCategory;
        return matchesSearch && matchesCat;
    });

    txListFull.innerHTML = filtered
        .map(
            (t) => `
      <li class="tx-item">
        <div>
          <strong>${t.category || "Uncategorized"}</strong>
          <div class="tx-meta">${formatDate(t.date)} • ${t.note || "—"}</div>
        </div>
        <div class="tx-amount ${t.type}">
          ${t.type === "expense" ? "-" : "+"}${formatMoney(t.amount)}
        </div>
      </li>`
        )
        .join("");

    dashboardTxList.innerHTML = transactions
        .slice(0, 5)
        .map(
            (t) => `
      <li class="tx-item">
        <div>
          <strong>${t.category || "Uncategorized"}</strong>
          <div class="tx-meta">${formatDate(t.date)} • ${t.note || "—"}</div>
        </div>
        <div class="tx-amount ${t.type}">
          ${t.type === "expense" ? "-" : "+"}${formatMoney(t.amount)}
        </div>
      </li>`
        )
        .join("");
}

function renderDashboard() {
    const month = new Date().getMonth();
    const year = new Date().getFullYear();

    const monthTx = transactions.filter((t) => {
        const d = new Date(t.date);
        return d.getMonth() === month && d.getFullYear() === year;
    });

    const income = monthTx
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + Number(t.amount || 0), 0);
    const expense = monthTx
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + Number(t.amount || 0), 0);
    const balance = transactions.reduce(
        (s, t) => s + (t.type === "income" ? Number(t.amount) : -Number(t.amount)),
        0
    );

    totalBalanceEl.textContent = formatMoney(balance);
    monthIncomeEl.textContent = formatMoney(income);
    monthExpenseEl.textContent = formatMoney(expense);

    renderBalanceTrendChart();
}

function renderAnalytics() {
    const income = transactions
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + Number(t.amount), 0);
    const expense = transactions
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + Number(t.amount), 0);

    analyticsIncomeEl.textContent = formatMoney(income);
    analyticsExpenseEl.textContent = formatMoney(expense);
    const savingRate = income ? Math.max(0, ((income - expense) / income) * 100) : 0;
    savingRateEl.textContent = `${savingRate.toFixed(1)}%`;

    const months = new Map();
    transactions.forEach((t) => {
        const key = new Date(t.date).toISOString().slice(0, 7);
        const prev = months.get(key) || { income: 0, expense: 0 };
        prev[t.type] += Number(t.amount);
        months.set(key, prev);
    });
    const avgExpense =
        [...months.values()].reduce((s, m) => s + m.expense, 0) /
        (months.size || 1);
    avgExpenseEl.textContent = formatMoney(avgExpense);

    // Top category
    const categoryTotals = {};
    transactions.forEach((t) => {
        if (t.type !== "expense") return;
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + Number(t.amount);
    });
    const top = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0];
    topCategoryEl.textContent = top ? `${top[0]} (${formatMoney(top[1])})` : "-";

    renderIncomeExpenseChart(income, expense);
    renderCategoryPieChart(categoryTotals);
}

function renderCategoryPieChart(categoryTotals) {
    const ctx = qs("#categoryPieChart");
    const labels = Object.keys(categoryTotals);
    const data = Object.values(categoryTotals);
    if (categoryPieChart) categoryPieChart.destroy();
    categoryPieChart = new Chart(ctx, {
        type: "pie",
        data: {
            labels,
            datasets: [
                {
                    data,
                    backgroundColor: ["#6366f1", "#22c55e", "#f97316", "#ef4444", "#14b8a6", "#eab308"]
                }
            ]
        },
        options: { plugins: { legend: { labels: { color: "#e5e7eb" } } } }
    });
}

function renderIncomeExpenseChart(income, expense) {
    const ctx = qs("#incomeExpenseChart");
    if (incomeExpenseChart) incomeExpenseChart.destroy();
    incomeExpenseChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels: ["Income", "Expense"],
            datasets: [
                {
                    label: "Amount",
                    data: [income, expense],
                    backgroundColor: ["#22c55e", "#ef4444"]
                }
            ]
        },
        options: {
            plugins: { legend: { display: false } },
            scales: {
                x: { ticks: { color: "#e5e7eb" } },
                y: { ticks: { color: "#e5e7eb" } }
            }
        }
    });
}

function renderBalanceTrendChart() {
    const ctx = qs("#balanceTrendChart");
    const sorted = [...transactions].sort(
        (a, b) => new Date(a.date) - new Date(b.date)
    );
    let running = 0;
    const labels = [];
    const data = [];
    sorted.forEach((t) => {
        running += t.type === "income" ? Number(t.amount) : -Number(t.amount);
        labels.push(formatDate(t.date));
        data.push(running);
    });
    if (balanceTrendChart) balanceTrendChart.destroy();
    balanceTrendChart = new Chart(ctx, {
        type: "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Balance",
                    data,
                    borderColor: "#6366f1",
                    backgroundColor: "rgba(99, 102, 241, 0.2)",
                    tension: 0.35,
                    fill: true
                }
            ]
        },
        options: {
            plugins: { legend: { display: false } },
            scales: {
                x: { ticks: { color: "#e5e7eb" } },
                y: { ticks: { color: "#e5e7eb" } }
            }
        }
    });
}

function renderCategories() {
    const list = categories.length
        ? categories
        : defaultCategories.map((name) => ({ name }));
    categoriesList.innerHTML = list.map((c) => `<li>${c.name}</li>`).join("");
}

function renderCategorySelect() {
    const list = categories.length
        ? categories
        : defaultCategories.map((name) => ({ name }));
    const opts = list.map((c) => `<option value="${c.name}">${c.name}</option>`).join("");
    categorySelect.innerHTML = opts;
    txCategoryFilter.innerHTML =
        `<option value="all">All Categories</option>` + opts;
}

// ---- Transactions modal ----
const openModal = () => modal.classList.remove("hidden");
const closeModal = () => modal.classList.add("hidden");

[addTxDashBtn, addTxViewBtn, addTxSidebarBtn].forEach((btn) =>
    btn?.addEventListener("click", openModal)
);
closeModalBtn?.addEventListener("click", closeModal);
modal?.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
});

txForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const type = txForm.type.value;
    const amount = Number(qs("#t-amount").value);
    const date = qs("#t-date").value || new Date().toISOString().slice(0, 10);
    const category = qs("#t-category").value;
    const note = qs("#t-note").value;

    try {
        await addDoc(userCollection("transactions"), {
            type,
            amount,
            date,
            category,
            note,
            createdAt: Date.now()
        });
        txForm.reset();
        qs("#type-expense").checked = true;
        closeModal();
    } catch (err) {
        alert(err.message);
    }
});

// ---- Category actions ----
addCategoryBtn?.addEventListener("click", async () => {
    const name = prompt("Category name?");
    if (!name || !currentUser) return;
    try {
        await addDoc(userCollection("categories"), {
            name,
            createdAt: Date.now()
        });
    } catch (err) {
        alert(err.message || "Could not add category.");
    }
});

// ---- Filters/search ----
txSearch?.addEventListener("input", renderTransactions);
txCategoryFilter?.addEventListener("change", renderTransactions);

// ---- Export CSV ----
exportCsvBtn?.addEventListener("click", () => {
    if (!transactions.length) {
        alert("No transactions to export.");
        return;
    }
    const header = ["type", "amount", "date", "category", "note"];
    const rows = transactions.map((t) =>
        [t.type, t.amount, t.date, t.category, `"${t.note || ""}"`].join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
});

// ---- Navigation ----
sidebarLinks.forEach((li) => {
    li.addEventListener("click", () => {
        sidebarLinks.forEach((l) => l.classList.remove("active"));
        li.classList.add("active");
        const view = li.getAttribute("data-view");
        views.forEach((v) => v.classList.toggle("active", v.id === view));
        views.forEach((v) => v.classList.toggle("hidden", v.id !== view));
        closeMobileMenu();
    });
});

// ---- Mobile nav ----
function openMobileMenu() {
    sidebar.classList.add("open");
    mobileOverlay.classList.add("visible");
}
function closeMobileMenu() {
    sidebar.classList.remove("open");
    mobileOverlay.classList.remove("visible");
}

mobileMenuBtn?.addEventListener("click", openMobileMenu);
mobileOverlay?.addEventListener("click", closeMobileMenu);

// ---- Settings ----
updateProfileBtn?.addEventListener("click", async () => {
    if (!currentUser) return;
    const name = settingsName.value.trim();
    const docRef = doc(db, "users", currentUser.uid, "profile", "basic");
    await setDoc(docRef, { name }, { merge: true });
    alert("Profile updated");
});

prefEmailNotif?.addEventListener("change", async (e) => {
    if (!currentUser) return;
    const docRef = doc(db, "users", currentUser.uid, "preferences", "main");
    await setDoc(docRef, { emailNotif: e.target.checked }, { merge: true });
});

deleteAccountBtn?.addEventListener("click", async () => {
    if (!currentUser) return;
    const ok = confirm("This will delete your account. Continue?");
    if (!ok) return;
    try {
        await deleteUser(currentUser);
        alert("Account deleted.");
    } catch (err) {
        alert(
            "Could not delete account. You may need to reauthenticate before deleting."
        );
    }
});

// ---- Init ----
document.addEventListener("DOMContentLoaded", () => {
    // set today default
    const today = new Date().toISOString().slice(0, 10);
    qs("#t-date").value = today;
});


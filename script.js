const API_BASE = "https://planerapi.gerdoo.app";
const STORAGE_KEY = "greenPlannerTasks";
const TOKEN_KEY = "greenPlannerToken";
const MIGRATION_KEY = "greenPlannerMigratedV1";
const PENDING_KEY = "greenPlannerPendingSyncV1";

const DAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
const CATEGORIES = { study: "درس و مطالعه", work: "کار", sport: "ورزش", fun: "تفریح", other: "سایر" };

function today() { const d = new Date(); d.setHours(12, 0, 0, 0); return d; }
function addDays(date, amount) { const d = new Date(date); d.setDate(d.getDate() + amount); d.setHours(12, 0, 0, 0); return d; }
function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function persianParts(date) {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date);
  const get = type => Number(parts.find(p => p.type === type).value);
  return { year: get("year"), month: get("month"), day: get("day") };
}
function findEndDate() {
  let d = new Date(START_DATE);
  for (let i = 0; i <= 800; i++) {
    const p = persianParts(d);
    if (p.year === 1407 && p.month === 9 && p.day === 30) return d;
    d = addDays(d, 1);
  }
  throw new Error("تاریخ پایان قابل محاسبه نیست.");
}
function formatDate(date, options = {}) { return new Intl.DateTimeFormat("fa-IR", { calendar: "persian", ...options }).format(date); }
function isInRange(date) { const k = dateKey(date); return k >= dateKey(START_DATE) && k <= dateKey(END_DATE); }
function isKeyInRange(key) { return key >= dateKey(START_DATE) && key <= dateKey(END_DATE); }
function getWeekStart(date) { const d = new Date(date); d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); d.setHours(12, 0, 0, 0); return d; }
function getFirstValidDate(start) { for (let i = 0; i < 7; i++) { const d = addDays(start, i); if (isInRange(d)) return d; } return null; }
function getLastValidDate(start) { for (let i = 6; i >= 0; i--) { const d = addDays(start, i); if (isInRange(d)) return d; } return null; }
function faNumber(n) { return new Intl.NumberFormat("fa-IR").format(n); }

const START_DATE = today();
const END_DATE = findEndDate();
let selectedDate = new Date(START_DATE);
let weekStart = getWeekStart(selectedDate);
let editingId = null;
let tasks = {};
let authExpired = false;

const $ = id => document.getElementById(id);

function normalizeTask(task) {
  return {
    id: String(task.id || (Date.now().toString() + Math.random().toString(16).slice(2))),
    title: String(task.title || ""),
    startTime: String(task.startTime || task.time || ""),
    endTime: String(task.endTime || ""),
    description: String(task.description || ""),
    category: CATEGORIES[task.category] ? task.category : "other",
    done: Boolean(task.done)
  };
}
function normalizeTaskMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result = {};
  for (const [key, list] of Object.entries(value)) {
    if (Array.isArray(list)) result[key] = list.map(normalizeTask);
  }
  return result;
}
function loadLocalTasks() {
  try { return normalizeTaskMap(JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")); }
  catch (e) { console.error("Local storage read error:", e); return {}; }
}
function saveLocalTasks() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
  catch (e) { console.error("Local storage write error:", e); alert("ذخیره نسخه پشتیبان مرورگر انجام نشد."); }
}
function loadPending() {
  try { return normalizeTaskMap(JSON.parse(localStorage.getItem(PENDING_KEY) || "{}")); }
  catch { return {}; }
}
function savePending(pending) { localStorage.setItem(PENDING_KEY, JSON.stringify(pending)); }

function showLogin(message = "") {
  authExpired = true;
  $("app").classList.add("hidden");
  $("loginScreen").classList.remove("hidden");
  $("loginMessage").textContent = message;
  $("loginPassword").value = "";
}
function showApp() {
  authExpired = false;
  $("loginScreen").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("loginMessage").textContent = "";
}
function logout(message = "") {
  sessionStorage.removeItem(TOKEN_KEY);
  showLogin(message);
}

async function apiRequest(path, options = {}) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers = { "Accept": "application/json", ...(options.headers || {}) };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (e) {
    throw new Error("ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کن.");
  }
  if (response.status === 401) {
    logout("نشست ورود منقضی شده است. دوباره وارد شو.");
    throw new Error("نشست ورود منقضی شده است.");
  }
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { detail: raw }; }
  if (!response.ok) throw new Error(data.detail || `خطای سرور (${response.status})`);
  return data;
}

async function login(password) {
  const response = await fetch(`${API_BASE}/api/login`, {
    method: "POST",
    headers: { "Accept": "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ password })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token) throw new Error(data.detail || "رمز عبور صحیح نیست یا ورود انجام نشد.");
  sessionStorage.setItem(TOKEN_KEY, data.token);
}

async function fetchRemoteTasks() {
  const start = dateKey(START_DATE);
  const end = dateKey(END_DATE);
  const data = await apiRequest(`/api/tasks?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`);
  return normalizeTaskMap(data);
}
async function putDay(key, dayTasks) {
  return apiRequest(`/api/tasks/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify(dayTasks.map(normalizeTask))
  });
}
function mergeTasks(remoteList = [], localList = []) {
  const map = new Map();
  for (const t of localList) map.set(t.id, normalizeTask(t));
  // When IDs collide, the server copy is treated as the latest saved version.
  for (const t of remoteList) map.set(t.id, normalizeTask(t));
  return [...map.values()].sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));
}

async function prepareTasksAfterLogin() {
  const remote = await fetchRemoteTasks();
  const local = loadLocalTasks();
  let pending = loadPending();

  // One-time migration: merge browser-only tasks into the database without deleting the local copy.
  if (localStorage.getItem(MIGRATION_KEY) !== "done") {
    for (const [key, localList] of Object.entries(local)) {
      if (!isKeyInRange(key) || !localList.length) continue;
      const merged = mergeTasks(remote[key] || [], localList);
      await putDay(key, merged);
      remote[key] = merged;
    }
    localStorage.setItem(MIGRATION_KEY, "done");
  }

  // Retry edits that were made while the connection was unavailable.
  for (const [key, list] of Object.entries(pending)) {
    if (!isKeyInRange(key)) continue;
    try {
      await putDay(key, list);
      remote[key] = list;
      delete pending[key];
      savePending(pending);
    } catch (e) {
      remote[key] = list;
      console.warn("Pending sync will be retried:", key, e);
    }
  }

  tasks = remote;
  saveLocalTasks();
  if (Object.keys(pending).length) {
    alert("برخی تغییرات هنوز با سرور همگام نشده‌اند؛ نسخه آن‌ها در همین مرورگر نگهداری شده و بعداً دوباره تلاش می‌شود.");
  }
}

async function persistDay(key) {
  saveLocalTasks();
  const pending = loadPending();
  pending[key] = tasks[key] || [];
  savePending(pending);
  try {
    await putDay(key, tasks[key] || []);
    const latest = loadPending();
    delete latest[key];
    savePending(latest);
    return true;
  } catch (e) {
    console.error("Task sync error:", e);
    if (!authExpired) alert(`تغییرات در مرورگر نگهداری شد اما به سرور نرسید.\n${e.message}\nبا اتصال دوباره، همگام‌سازی مجدد انجام می‌شود.`);
    return false;
  }
}

function getDayTasks(date) { return tasks[dateKey(date)] || []; }

function renderHeader() {
  $("todayLabel").textContent = "امروز: " + formatDate(START_DATE, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  $("weekLabel").textContent = formatDate(weekStart, { day: "numeric", month: "short" }) + " تا " + formatDate(addDays(weekStart, 6), { day: "numeric", month: "short" });
  $("dateRange").textContent = "بازه برنامه‌ریزی: " + formatDate(START_DATE, { day: "numeric", month: "long", year: "numeric" }) + " تا " + formatDate(END_DATE, { day: "numeric", month: "long", year: "numeric" });
}
function renderDays() {
  const container = $("days"); container.innerHTML = "";
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i), key = dateKey(date), valid = isInRange(date);
    const button = document.createElement("button"); button.className = "day";
    if (key === dateKey(selectedDate)) button.classList.add("active");
    if (key === dateKey(START_DATE)) button.classList.add("today");
    button.disabled = !valid;
    const name = document.createElement("span"); name.textContent = DAYS[i];
    const number = document.createElement("strong"); number.textContent = formatDate(date, { day: "numeric" });
    const count = document.createElement("small"); count.textContent = valid ? faNumber(getDayTasks(date).length) + " برنامه" : "خارج از بازه";
    button.append(name, number, count);
    button.addEventListener("click", () => { if (!valid) return; selectedDate = date; cancelEditing(); render(); });
    container.appendChild(button);
  }
  const previousWeek = addDays(weekStart, -7), nextWeek = addDays(weekStart, 7);
  $("prevWeek").disabled = !getLastValidDate(previousWeek);
  $("nextWeek").disabled = !getFirstValidDate(nextWeek);
}
function timeToMinutes(time) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [h, m] = time.split(":").map(Number); return h * 60 + m;
}
function getDuration(start, end) {
  const a = timeToMinutes(start), b = timeToMinutes(end); if (a === null || b === null) return "";
  const diff = b - a; if (diff <= 0) return "";
  const h = Math.floor(diff / 60), m = diff % 60;
  if (h && m) return `${faNumber(h)} ساعت و ${faNumber(m)} دقیقه`;
  if (h) return `${faNumber(h)} ساعت`;
  return `${faNumber(m)} دقیقه`;
}
function createElement(tag, className, text) {
  const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el;
}
function renderTasks() {
  const container = $("taskList"); container.innerHTML = "";
  const dayIndex = (selectedDate.getDay() + 1) % 7;
  const currentTasks = [...getDayTasks(selectedDate)].sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));
  $("selectedDayTitle").textContent = "برنامه‌های " + DAYS[dayIndex] + " - " + formatDate(selectedDate, { day: "numeric", month: "long" });
  $("dayTaskCount").textContent = faNumber(currentTasks.length) + " برنامه";
  if (!currentTasks.length) {
    const empty = createElement("div", "empty-state"), icon = createElement("div", "empty-icon", "✦"), message = createElement("p", "", "برای این روز هنوز برنامه‌ای ثبت نکردی.");
    empty.append(icon, message); container.appendChild(empty); return;
  }
  currentTasks.forEach(task => {
    const item = createElement("div", "task-item category-" + (task.category || "other"));
    if (task.done) item.classList.add("done");
    const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.className = "task-check"; checkbox.checked = Boolean(task.done); checkbox.setAttribute("aria-label", "انجام برنامه");
    checkbox.addEventListener("change", () => updateTask(task.id, { done: checkbox.checked }));
    const info = createElement("div", "task-info"), name = createElement("div", "task-name", task.title);
    const time = createElement("div", "task-time", task.startTime ? task.startTime + " تا " + (task.endTime || "--:--") : "ساعت ثبت نشده"); info.append(name, time);
    if (task.description) info.appendChild(createElement("div", "task-description", task.description));
    const duration = getDuration(task.startTime, task.endTime);
    if (duration) info.appendChild(createElement("div", "task-duration", "مدت فعالیت: " + duration));
    info.appendChild(createElement("span", "category-label", CATEGORIES[task.category] || "سایر"));
    info.appendChild(createElement("div", "task-status", task.done ? "✓ این برنامه انجام شده است" : "○ هنوز انجام نشده"));
    const actions = createElement("div", "task-actions"), edit = createElement("button", "edit-btn", "✎"), remove = createElement("button", "delete-btn", "×");
    edit.type = remove.type = "button"; edit.title = "ویرایش برنامه"; remove.title = "حذف برنامه";
    edit.addEventListener("click", () => startEditing(task.id)); remove.addEventListener("click", () => deleteTask(task.id));
    actions.append(edit, remove); item.append(checkbox, info, actions); container.appendChild(item);
  });
}
function getWeekTasks() {
  let result = []; for (let i = 0; i < 7; i++) { const d = addDays(weekStart, i); if (isInRange(d)) result = result.concat(getDayTasks(d)); } return result;
}
function updateStats() {
  const current = getWeekTasks(), total = current.length, completed = current.filter(t => t.done).length, remaining = total - completed;
  $("totalTasks").textContent = faNumber(total); $("completedTasks").textContent = faNumber(completed); $("remainingTasks").textContent = faNumber(remaining);
  const percent = total ? Math.round(completed / total * 100) : 0;
  $("progressPercent").textContent = faNumber(percent) + "٪"; $("progressBar").style.width = percent + "%";
}
function resetForm() {
  $("taskForm").reset(); editingId = null; $("formHeading").textContent = "برنامه جدید"; $("submitBtn").textContent = "+ افزودن برنامه"; $("cancelEdit").classList.add("hidden");
}
function cancelEditing() { resetForm(); }
function startEditing(id) {
  const task = getDayTasks(selectedDate).find(t => t.id === id); if (!task) return;
  editingId = id; $("taskTitle").value = task.title; $("taskStart").value = task.startTime || ""; $("taskEnd").value = task.endTime || ""; $("taskDescription").value = task.description || ""; $("taskCategory").value = task.category || "other";
  $("formHeading").textContent = "ویرایش برنامه"; $("submitBtn").textContent = "ذخیره تغییرات"; $("cancelEdit").classList.remove("hidden");
  $("activityFormSection").scrollIntoView({ behavior: "smooth", block: "center" }); $("taskTitle").focus();
}
function validateForm(start, end) {
  if (timeToMinutes(start) === null || timeToMinutes(end) === null) { alert("لطفاً ساعت شروع و پایان را درست وارد کن."); return false; }
  if (timeToMinutes(end) <= timeToMinutes(start)) { alert("ساعت پایان باید بعد از ساعت شروع باشد."); return false; }
  return true;
}

$("taskForm").addEventListener("submit", async event => {
  event.preventDefault();
  const title = $("taskTitle").value.trim(), startTime = $("taskStart").value, endTime = $("taskEnd").value;
  const description = $("taskDescription").value.trim(), category = $("taskCategory").value;
  if (!title) return alert("عنوان برنامه را وارد کن.");
  if (!isInRange(selectedDate)) return alert("این تاریخ خارج از محدوده برنامه‌ریزی است.");
  if (!validateForm(startTime, endTime)) return;
  if (!CATEGORIES[category]) return alert("دسته‌بندی معتبر نیست.");
  const key = dateKey(selectedDate); if (!tasks[key]) tasks[key] = [];
  if (editingId) {
    const index = tasks[key].findIndex(t => t.id === editingId);
    if (index !== -1) tasks[key][index] = { ...tasks[key][index], title, startTime, endTime, description, category };
  } else {
    tasks[key].push({ id: Date.now().toString() + Math.random().toString(16).slice(2), title, startTime, endTime, description, category, done: false });
  }
  resetForm(); render(); await persistDay(key);
});
$("cancelEdit").addEventListener("click", cancelEditing);
async function updateTask(id, changes) {
  const key = dateKey(selectedDate);
  tasks[key] = getDayTasks(selectedDate).map(t => t.id === id ? { ...t, ...changes } : t);
  render(); await persistDay(key);
}
async function deleteTask(id) {
  if (!confirm("آیا مطمئنی که می‌خواهی این برنامه را حذف کنی؟")) return;
  const key = dateKey(selectedDate); tasks[key] = getDayTasks(selectedDate).filter(t => t.id !== id);
  if (editingId === id) resetForm(); render(); await persistDay(key);
}
$("prevWeek").addEventListener("click", () => {
  const previous = addDays(weekStart, -7), validDate = getLastValidDate(previous); if (!validDate) return;
  weekStart = previous; selectedDate = validDate; resetForm(); render();
});
$("nextWeek").addEventListener("click", () => {
  const next = addDays(weekStart, 7), validDate = getFirstValidDate(next); if (!validDate) return;
  weekStart = next; selectedDate = validDate; resetForm(); render();
});
function render() { renderHeader(); renderDays(); renderTasks(); updateStats(); }

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("loginButton"), password = $("loginPassword").value;
  button.disabled = true; button.textContent = "در حال ورود..."; $("loginMessage").textContent = "";
  try {
    await login(password);
    await prepareTasksAfterLogin();
    showApp(); render();
  } catch (e) {
    console.error(e);
    sessionStorage.removeItem(TOKEN_KEY);
    $("loginMessage").textContent = e.message || "ورود انجام نشد.";
  } finally { button.disabled = false; button.textContent = "ورود به برنامه‌ریز"; }
});
$("logoutButton").addEventListener("click", () => logout("از حساب خارج شدی. برای ورود دوباره رمز را وارد کن."));

async function startApplication() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) { showLogin(); return; }
  try {
    await prepareTasksAfterLogin();
    showApp(); render();
  } catch (e) {
    console.error(e);
    if (!authExpired) showLogin("بارگذاری برنامه‌ها انجام نشد: " + e.message);
  }
}
startApplication();

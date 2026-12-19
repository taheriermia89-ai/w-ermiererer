
const days = [
  "شنبه", "یکشنبه", "دوشنبه",
  "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"
];

const categories = {
  study: "درس و مطالعه",
  work: "کار",
  sport: "ورزش",
  fun: "تفریح",
  other: "سایر"
};

const storageKey = "greenPlannerTasks";

let tasks = loadTasks();

function localToday() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
}

function addDays(date, amount) {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  d.setHours(12, 0, 0, 0);
  return d;
}

function persianParts(date) {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
    year: "numeric",
    month: "numeric",
    day: "numeric"
  }).formatToParts(date);

  const get = type => Number(parts.find(p => p.type === type).value);

  return {
    year: get("year"),
    month: get("month"),
    day: get("day")
  };
}

// پیدا کردن دقیق ۳۰ آذر ۱۴۰۷
function findEndDate() {
  let date = localToday();

  for (let i = 0; i <= 800; i++) {
    const p = persianParts(date);

    if (p.year === 1407 && p.month === 9 && p.day === 30) {
      return date;
    }

    date = addDays(date, 1);
  }

  // فقط برای شرایط غیرمنتظره در تقویم دستگاه
  const fallback = new Date(localToday());
  fallback.setFullYear(fallback.getFullYear() + 2);
  return fallback;
}

const startDate = localToday();
const endDate = findEndDate();

let selectedDate = new Date(startDate);

function getWeekStart(date) {
  const d = new Date(date);
  const offset = (d.getDay() + 1) % 7;
  d.setDate(d.getDate() - offset);
  d.setHours(12, 0, 0, 0);
  return d;
}

let weekStart = getWeekStart(selectedDate);

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDate(date, options = {}) {
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    ...options
  }).format(date);
}

function isInRange(date) {
  const key = dateKey(date);
  return key >= dateKey(startDate) && key <= dateKey(endDate);
}

function loadTasks() {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
}

function saveTasks() {
  localStorage.setItem(storageKey, JSON.stringify(tasks));
}

function getDayTasks(date) {
  return tasks[dateKey(date)] || [];
}

function renderHeader() {
  document.getElementById("todayLabel").textContent =
    "امروز: " + formatDate(startDate, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  document.getElementById("weekLabel").textContent =
    formatDate(weekStart, {
      day: "numeric",
      month: "short"
    }) + " تا " +
    formatDate(addDays(weekStart, 6), {
      day: "numeric",
      month: "short"
    });

  document.getElementById("dateRange").textContent =
    "بازه برنامه‌ریزی: " +
    formatDate(startDate, {
      day: "numeric",
      month: "long",
      year: "numeric"
    }) + " تا " +
    formatDate(endDate, {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
}

function renderDays() {
  const container = document.getElementById("days");
  container.innerHTML = "";

  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const key = dateKey(date);
    const valid = isInRange(date);

    const button = document.createElement("button");
    button.className = "day";

    if (key === dateKey(selectedDate)) {
      button.classList.add("active");
    }

    if (key === dateKey(startDate)) {
      button.classList.add("today");
    }

    button.disabled = !valid;

    const name = document.createElement("span");
    name.textContent = days[i];

    const number = document.createElement("strong");
    number.textContent = formatDate(date, {
      day: "numeric"
    });

    const count = document.createElement("small");
    count.textContent = valid
      ? formatDate(new Date(2000, 0, getDayTasks(date).length), {
          day: "numeric"
        }) + " کار"
      : "خارج از بازه";

    button.append(name, number, count);

    button.addEventListener("click", () => {
      if (!valid) return;
      selectedDate = date;
      render();
    });

    container.appendChild(button);
  }

  const previous = addDays(weekStart, -7);
  const next = addDays(weekStart, 7);

  document.getElementById("prevWeek").disabled =
    addDays(previous, 6) < startDate;

  document.getElementById("nextWeek").disabled =
    next > endDate;
}

function renderTasks() {
  const container = document.getElementById("taskList");
  container.innerHTML = "";

  const dayIndex = (selectedDate.getDay() + 1) % 7;
  const currentTasks = [...getDayTasks(selectedDate)];

  currentTasks.sort((a, b) => a.time.localeCompare(b.time));

  document.getElementById("selectedDayTitle").textContent =
    "برنامه‌های " + days[dayIndex] + " - " +
    formatDate(selectedDate, {
      day: "numeric",
      month: "long"
    });

  document.getElementById("dayTaskCount").textContent =
    currentTasks.length + " برنامه";

  if (!currentTasks.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    const icon = document.createElement("div");
    icon.className = "empty-icon";
    icon.textContent = "✦";

    const message = document.createElement("p");
    message.textContent = "برای این روز هنوز برنامه‌ای ثبت نکردی.";

    empty.append(icon, message);
    container.appendChild(empty);
    return;
  }

  currentTasks.forEach(task => {
    const item = document.createElement("div");
    item.className = "task-item category-" + (task.category || "other");

    if (task.done) item.classList.add("done");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = task.done;
    checkbox.setAttribute("aria-label", "انجام شد");

    checkbox.addEventListener("change", () => {
      updateTask(task.id, { done: checkbox.checked });
    });

    const info = document.createElement("div");
    info.className = "task-info";

    const name = document.createElement("div");
    name.className = "task-name";
    name.textContent = task.title;

    const time = document.createElement("div");
    time.className = "task-time";
    time.textContent = task.time;

    const category = document.createElement("span");
    category.className = "category-label";
    category.textContent = categories[task.category] || "سایر";

    info.append(name, time, category);

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const edit = document.createElement("button");
    edit.className = "edit-btn";
    edit.textContent = "✎";
    edit.title = "ویرایش برنامه";

    edit.addEventListener("click", () => editTask(task.id));

    const remove = document.createElement("button");
    remove.className = "delete-btn";
    remove.textContent = "×";
    remove.title = "حذف برنامه";

    remove.addEventListener("click", () => deleteTask(task.id));

    actions.append(edit, remove);
    item.append(checkbox, info, actions);
    container.appendChild(item);
  });
}

function getWeekTasks() {
  let result = [];

  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);

    if (isInRange(date)) {
      result = result.concat(getDayTasks(date));
    }
  }

  return result;
}

function updateStats() {
  const current = getWeekTasks();
  const total = current.length;
  const completed = current.filter(task => task.done).length;
  const remaining = total - completed;

  const fa = value => new Intl.NumberFormat("fa-IR").format(value);

  document.getElementById("totalTasks").textContent = fa(total);
  document.getElementById("completedTasks").textContent = fa(completed);
  document.getElementById("remainingTasks").textContent = fa(remaining);

  const percent = total
    ? Math.round((completed / total) * 100)
    : 0;

  document.getElementById("progressPercent").textContent =
    fa(percent) + "٪";

  document.getElementById("progressBar").style.width =
    percent + "%";
}

function addTask(title, time, category) {
  if (!isInRange(selectedDate)) {
    alert("این تاریخ خارج از محدوده برنامه‌ریزی است.");
    return;
  }

  const key = dateKey(selectedDate);

  if (!tasks[key]) tasks[key] = [];

  tasks[key].push({
    id: Date.now().toString() + Math.random().toString(16).slice(2),
    title,
    time,
    category,
    done: false
  });

  saveTasks();
  render();
}

function updateTask(id, changes) {
  const key = dateKey(selectedDate);

  tasks[key] = getDayTasks(selectedDate).map(task =>
    task.id === id ? { ...task, ...changes } : task
  );

  saveTasks();
  render();
}

function deleteTask(id) {
  const key = dateKey(selectedDate);

  tasks[key] = getDayTasks(selectedDate).filter(
    task => task.id !== id
  );

  saveTasks();
  render();
}

function editTask(id) {
  const task = getDayTasks(selectedDate).find(t => t.id === id);
  if (!task) return;

  const newTitle = prompt("عنوان جدید برنامه:", task.title);

  if (newTitle === null) return;

  const title = newTitle.trim();

  if (!title) {
    alert("عنوان برنامه نمی‌تواند خالی باشد.");
    return;
  }

  const newTime = prompt("ساعت جدید (مثلاً 18:30):", task.time);

  if (newTime === null) return;

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(newTime)) {
    alert("فرمت ساعت صحیح نیست. مثال: 18:30");
    return;
  }

  updateTask(id, {
    title,
    time: newTime
  });
}

document.getElementById("taskForm").addEventListener("submit", event => {
  event.preventDefault();

  const title = document.getElementById("taskTitle").value.trim();
  const time = document.getElementById("taskTime").value;
  const category = document.getElementById("taskCategory").value;

  if (!title || !time) return;

  addTask(title, time, category);
  event.target.reset();
});

document.getElementById("prevWeek").addEventListener("click", () => {
  const previous = addDays(weekStart, -7);

  if (addDays(previous, 6) < startDate) return;

  weekStart = previous;
  selectedDate = addDays(weekStart, 6);

  if (selectedDate > endDate) selectedDate = new Date(endDate);

  render();
});

document.getElementById("nextWeek").addEventListener("click", () => {
  const next = addDays(weekStart, 7);

  if (next > endDate) return;

  weekStart = next;
  selectedDate = new Date(weekStart);

  render();
});

function render() {
  renderHeader();
  renderDays();
  renderTasks();
  updateStats();
}

render();

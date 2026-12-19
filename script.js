
const days = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه"
];

const storageKey = "greenPlannerTasks";

let tasks = loadTasks();
let selectedDate = new Date();
let weekStart = getWeekStart(new Date());

const daysContainer = document.getElementById("days");
const taskList = document.getElementById("taskList");
const taskForm = document.getElementById("taskForm");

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

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function getWeekStart(date) {
  const result = new Date(date);
  const offset = (result.getDay() + 1) % 7;

  result.setDate(result.getDate() - offset);
  result.setHours(0, 0, 0, 0);

  return result;
}

function persianDate(date, options = {}) {
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    ...options
  }).format(date);
}

function getDayTasks(date) {
  return tasks[dateKey(date)] || [];
}

function renderHeader() {
  document.getElementById("todayLabel").textContent =
    "امروز: " + persianDate(new Date(), {
      day: "numeric",
      month: "long",
      weekday: "long"
    });

  const end = addDays(weekStart, 6);

  document.getElementById("weekLabel").textContent =
    persianDate(weekStart, {
      day: "numeric",
      month: "short"
    }) + " تا " +
    persianDate(end, {
      day: "numeric",
      month: "short"
    });
}

function renderDays() {
  daysContainer.innerHTML = "";

  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const key = dateKey(date);

    const button = document.createElement("button");
    button.className = "day";

    if (key === dateKey(selectedDate)) {
      button.classList.add("active");
    }

    const name = document.createElement("span");
    name.textContent = days[i];

    const number = document.createElement("strong");
    number.textContent = persianDate(date, {
      day: "numeric"
    });

    button.append(name, number);

    button.addEventListener("click", () => {
      selectedDate = date;
      render();
    });

    daysContainer.appendChild(button);
  }
}

function renderTasks() {
  const currentTasks = [...getDayTasks(selectedDate)];

  currentTasks.sort((a, b) =>
    a.time.localeCompare(b.time)
  );

  taskList.innerHTML = "";

  document.getElementById("selectedDayTitle").textContent =
    "برنامه‌های " + days[(selectedDate.getDay() + 1) % 7];

  document.getElementById("dayTaskCount").textContent =
    persianDate(new Date(2000, 0, currentTasks.length), {
      day: "numeric"
    }) + " برنامه";

  if (currentTasks.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "هنوز برنامه‌ای برای این روز ثبت نکردی.";

    taskList.appendChild(empty);
    return;
  }

  currentTasks.forEach(task => {
    const item = document.createElement("div");
    item.className = "task-item";

    if (task.done) {
      item.classList.add("done");
    }

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = task.done;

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

    info.append(name, time);

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-btn";
    deleteButton.textContent = "×";
    deleteButton.title = "حذف برنامه";

    deleteButton.addEventListener("click", () => {
      deleteTask(task.id);
    });

    item.append(checkbox, info, deleteButton);
    taskList.appendChild(item);
  });
}

function updateStats() {
  let total = 0;
  let completed = 0;

  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const dayTasks = getDayTasks(date);

    total += dayTasks.length;
    completed += dayTasks.filter(task => task.done).length;
  }

  document.getElementById("totalTasks").textContent =
    persianDate(new Date(2000, 0, total), { day: "numeric" });

  document.getElementById("completedTasks").textContent =
    persianDate(new Date(2000, 0, completed), { day: "numeric" });

  document.getElementById("remainingTasks").textContent =
    persianDate(new Date(2000, 0, total - completed), { day: "numeric" });
}

function addTask(title, time) {
  const key = dateKey(selectedDate);

  if (!tasks[key]) {
    tasks[key] = [];
  }

  tasks[key].push({
    id: Date.now().toString() + Math.random().toString(16).slice(2),
    title,
    time,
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

taskForm.addEventListener("submit", event => {
  event.preventDefault();

  const title = document.getElementById("taskTitle").value.trim();
  const time = document.getElementById("taskTime").value;

  if (!title || !time) return;

  addTask(title, time);

  taskForm.reset();
});

document.getElementById("prevWeek").addEventListener("click", () => {
  weekStart = addDays(weekStart, -7);
  selectedDate = new Date(weekStart);

  render();
});

document.getElementById("nextWeek").addEventListener("click", () => {
  weekStart = addDays(weekStart, 7);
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

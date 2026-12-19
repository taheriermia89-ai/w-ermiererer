
const STORAGE_KEY = "greenPlannerTasks";

const DAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه"
];

const CATEGORIES = {
  study: "درس و مطالعه",
  work: "کار",
  sport: "ورزش",
  fun: "تفریح",
  other: "سایر"
};

// Date utilities

function today() {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  return date;
}

function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  result.setHours(12, 0, 0, 0);
  return result;
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function persianParts(date) {
  const parts = new Intl.DateTimeFormat(
    "en-US-u-ca-persian-nu-latn",
    {
      year: "numeric",
      month: "numeric",
      day: "numeric"
    }
  ).formatToParts(date);

  const get = type =>
    Number(parts.find(part => part.type === type).value);

  return {
    year: get("year"),
    month: get("month"),
    day: get("day")
  };
}

function findEndDate() {
  let date = new Date(START_DATE);

  for (let i = 0; i <= 800; i++) {
    const p = persianParts(date);

    if (p.year === 1407 && p.month === 9 && p.day === 30) {
      return date;
    }

    date = addDays(date, 1);
  }

  throw new Error("تاریخ پایان قابل محاسبه نیست.");
}

function formatDate(date, options = {}) {
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    ...options
  }).format(date);
}

function isInRange(date) {
  const key = dateKey(date);

  return key >= dateKey(START_DATE) &&
         key <= dateKey(END_DATE);
}

function getWeekStart(date) {
  const result = new Date(date);
  const offset = (result.getDay() + 1) % 7;

  result.setDate(result.getDate() - offset);
  result.setHours(12, 0, 0, 0);

  return result;
}

function getFirstValidDate(start) {
  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i);

    if (isInRange(date)) return date;
  }

  return null;
}

function getLastValidDate(start) {
  for (let i = 6; i >= 0; i--) {
    const date = addDays(start, i);

    if (isInRange(date)) return date;
  }

  return null;
}

function faNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// Date range

const START_DATE = today();
const END_DATE = findEndDate();

let selectedDate = new Date(START_DATE);
let weekStart = getWeekStart(selectedDate);
let editingId = null;

// Storage

function loadTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return {};

    const parsed = JSON.parse(saved);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    // Compatibility with previous versions
    for (const key of Object.keys(parsed)) {
      if (!Array.isArray(parsed[key])) {
        delete parsed[key];
        continue;
      }

      parsed[key] = parsed[key].map(task => ({
        id: task.id || (
          Date.now().toString() +
          Math.random().toString(16).slice(2)
        ),
        title: task.title || "",
        startTime: task.startTime || task.time || "",
        endTime: task.endTime || "",
        description: task.description || "",
        category: CATEGORIES[task.category] ? task.category : "other",
        done: Boolean(task.done)
      }));
    }

    return parsed;

  } catch (error) {
    console.error("Storage error:", error);
    return {};
  }
}

let tasks = loadTasks();

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    alert("ذخیره اطلاعات انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کن.");
    console.error(error);
  }
}

function getDayTasks(date) {
  return tasks[dateKey(date)] || [];
}

// Header

function renderHeader() {
  document.getElementById("todayLabel").textContent =
    "امروز: " +
    formatDate(START_DATE, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  document.getElementById("weekLabel").textContent =
    formatDate(weekStart, {
      day: "numeric",
      month: "short"
    }) +
    " تا " +
    formatDate(addDays(weekStart, 6), {
      day: "numeric",
      month: "short"
    });

  document.getElementById("dateRange").textContent =
    "بازه برنامه‌ریزی: " +
    formatDate(START_DATE, {
      day: "numeric",
      month: "long",
      year: "numeric"
    }) +
    " تا " +
    formatDate(END_DATE, {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
}

// Weekly calendar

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

    if (key === dateKey(START_DATE)) {
      button.classList.add("today");
    }

    button.disabled = !valid;

    const name = document.createElement("span");
    name.textContent = DAYS[i];

    const number = document.createElement("strong");
    number.textContent = formatDate(date, {
      day: "numeric"
    });

    const count = document.createElement("small");
    count.textContent = valid
      ? faNumber(getDayTasks(date).length) + " برنامه"
      : "خارج از بازه";

    button.append(name, number, count);

    button.addEventListener("click", () => {
      if (!valid) return;

      selectedDate = date;
      cancelEditing();
      render();
    });

    container.appendChild(button);
  }

  const previousWeek = addDays(weekStart, -7);
  const nextWeek = addDays(weekStart, 7);

  document.getElementById("prevWeek").disabled =
    !getLastValidDate(previousWeek);

  document.getElementById("nextWeek").disabled =
    !getFirstValidDate(nextWeek);
}

// Task rendering

function timeToMinutes(time) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return null;
  }

  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function getDuration(start, end) {
  const startMinutes = timeToMinutes(start);
  const endMinutes = timeToMinutes(end);

  if (startMinutes === null || endMinutes === null) return "";

  const difference = endMinutes - startMinutes;

  if (difference <= 0) return "";

  const hours = Math.floor(difference / 60);
  const minutes = difference % 60;

  if (hours && minutes) return `${faNumber(hours)} ساعت و ${faNumber(minutes)} دقیقه`;
  if (hours) return `${faNumber(hours)} ساعت`;

  return `${faNumber(minutes)} دقیقه`;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}

function renderTasks() {
  const container = document.getElementById("taskList");
  container.innerHTML = "";

  const dayIndex = (selectedDate.getDay() + 1) % 7;
  const currentTasks = [...getDayTasks(selectedDate)];

  currentTasks.sort((a, b) =>
    (a.startTime || "").localeCompare(b.startTime || "")
  );

  document.getElementById("selectedDayTitle").textContent =
    "برنامه‌های " + DAYS[dayIndex] + " - " +
    formatDate(selectedDate, {
      day: "numeric",
      month: "long"
    });

  document.getElementById("dayTaskCount").textContent =
    faNumber(currentTasks.length) + " برنامه";

  if (!currentTasks.length) {
    const empty = createElement("div", "empty-state");
    const icon = createElement("div", "empty-icon", "✦");
    const message = createElement(
      "p",
      "",
      "برای این روز هنوز برنامه‌ای ثبت نکردی."
    );

    empty.append(icon, message);
    container.appendChild(empty);
    return;
  }

  currentTasks.forEach(task => {
    const item = createElement(
      "div",
      "task-item category-" + (task.category || "other")
    );

    if (task.done) item.classList.add("done");

    // Completion checkbox

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = Boolean(task.done);
    checkbox.setAttribute("aria-label", "انجام برنامه");

    checkbox.addEventListener("change", () => {
      updateTask(task.id, {
        done: checkbox.checked
      });
    });

    // Task information

    const info = createElement("div", "task-info");

    const name = createElement("div", "task-name", task.title);

    const time = createElement(
      "div",
      "task-time",
      task.startTime
        ? task.startTime + " تا " + (task.endTime || "--:--")
        : "ساعت ثبت نشده"
    );

    info.append(name, time);

    if (task.description) {
      const description = createElement(
        "div",
        "task-description",
        task.description
      );

      info.appendChild(description);
    }

    const durationText = getDuration(
      task.startTime,
      task.endTime
    );

    if (durationText) {
      info.appendChild(
        createElement(
          "div",
          "task-duration",
          "مدت فعالیت: " + durationText
        )
      );
    }

    const category = createElement(
      "span",
      "category-label",
      CATEGORIES[task.category] || "سایر"
    );

    const status = createElement(
      "div",
      "task-status",
      task.done
        ? "✓ این برنامه انجام شده است"
        : "○ هنوز انجام نشده"
    );

    info.append(category, status);

    // Actions

    const actions = createElement("div", "task-actions");

    const edit = createElement("button", "edit-btn", "✎");
    edit.type = "button";
    edit.title = "ویرایش برنامه";

    edit.addEventListener("click", () => {
      startEditing(task.id);
    });

    const remove = createElement("button", "delete-btn", "×");
    remove.type = "button";
    remove.title = "حذف برنامه";

    remove.addEventListener("click", () => {
      deleteTask(task.id);
    });

    actions.append(edit, remove);
    item.append(checkbox, info, actions);
    container.appendChild(item);
  });
}

// Weekly statistics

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

  document.getElementById("totalTasks").textContent =
    faNumber(total);

  document.getElementById("completedTasks").textContent =
    faNumber(completed);

  document.getElementById("remainingTasks").textContent =
    faNumber(remaining);

  const percent = total
    ? Math.round((completed / total) * 100)
    : 0;

  document.getElementById("progressPercent").textContent =
    faNumber(percent) + "٪";

  document.getElementById("progressBar").style.width =
    percent + "%";
}

// Form and validation

function resetForm() {
  document.getElementById("taskForm").reset();
  editingId = null;

  document.getElementById("formHeading").textContent =
    "برنامه جدید";

  document.getElementById("submitBtn").textContent =
    "+ افزودن برنامه";

  document.getElementById("cancelEdit").classList.add("hidden");
}

function cancelEditing() {
  resetForm();
}

function startEditing(id) {
  const task = getDayTasks(selectedDate).find(
    item => item.id === id
  );

  if (!task) return;

  editingId = id;

  document.getElementById("taskTitle").value = task.title;
  document.getElementById("taskStart").value =
    task.startTime || "";

  document.getElementById("taskEnd").value =
    task.endTime || "";

  document.getElementById("taskDescription").value =
    task.description || "";

  document.getElementById("taskCategory").value =
    task.category || "other";

  document.getElementById("formHeading").textContent =
    "ویرایش برنامه";

  document.getElementById("submitBtn").textContent =
    "ذخیره تغییرات";

  document.getElementById("cancelEdit").classList.remove("hidden");

  document.getElementById("activityFormSection").scrollIntoView({
    behavior: "smooth",
    block: "center"
  });

  document.getElementById("taskTitle").focus();
}

function validateForm(startTime, endTime) {
  if (
    timeToMinutes(startTime) === null ||
    timeToMinutes(endTime) === null
  ) {
    alert("لطفاً ساعت شروع و پایان را درست وارد کن.");
    return false;
  }

  if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    alert("ساعت پایان باید بعد از ساعت شروع باشد.");
    return false;
  }

  return true;
}

// Add or edit activity

document.getElementById("taskForm").addEventListener(
  "submit",
  event => {
    event.preventDefault();

    const title = document.getElementById("taskTitle").value.trim();
    const startTime = document.getElementById("taskStart").value;
    const endTime = document.getElementById("taskEnd").value;

    const description =
      document.getElementById("taskDescription").value.trim();

    const category =
      document.getElementById("taskCategory").value;

    if (!title) {
      alert("عنوان برنامه را وارد کن.");
      return;
    }

    if (!isInRange(selectedDate)) {
      alert("این تاریخ خارج از محدوده برنامه‌ریزی است.");
      return;
    }

    if (!validateForm(startTime, endTime)) return;

    if (!CATEGORIES[category]) {
      alert("دسته‌بندی معتبر نیست.");
      return;
    }

    const key = dateKey(selectedDate);

    if (!tasks[key]) tasks[key] = [];

    if (editingId) {
      const index = tasks[key].findIndex(
        task => task.id === editingId
      );

      if (index !== -1) {
        tasks[key][index] = {
          ...tasks[key][index],
          title,
          startTime,
          endTime,
          description,
          category
        };
      }

    } else {
      tasks[key].push({
        id: Date.now().toString() +
            Math.random().toString(16).slice(2),
        title,
        startTime,
        endTime,
        description,
        category,
        done: false
      });
    }

    saveTasks();
    resetForm();
    render();
  }
);

// Cancel edit

document.getElementById("cancelEdit").addEventListener(
  "click",
  cancelEditing
);

// Update task status

function updateTask(id, changes) {
  const key = dateKey(selectedDate);

  tasks[key] = getDayTasks(selectedDate).map(task =>
    task.id === id
      ? { ...task, ...changes }
      : task
  );

  saveTasks();
  render();
}

// Delete activity

function deleteTask(id) {
  const accepted = confirm(
    "آیا مطمئنی که می‌خواهی این برنامه را حذف کنی؟"
  );

  if (!accepted) return;

  const key = dateKey(selectedDate);

  tasks[key] = getDayTasks(selectedDate).filter(
    task => task.id !== id
  );

  if (editingId === id) resetForm();

  saveTasks();
  render();
}

// Week navigation

document.getElementById("prevWeek").addEventListener(
  "click",
  () => {
    const previous = addDays(weekStart, -7);
    const validDate = getLastValidDate(previous);

    if (!validDate) return;

    weekStart = previous;
    selectedDate = validDate;

    resetForm();
    render();
  }
);

document.getElementById("nextWeek").addEventListener(
  "click",
  () => {
    const next = addDays(weekStart, 7);
    const validDate = getFirstValidDate(next);

    if (!validDate) return;

    weekStart = next;
    selectedDate = validDate;

    resetForm();
    render();
  }
);

// Main render

function render() {
  renderHeader();
  renderDays();
  renderTasks();
  updateStats();
}

// Start application

render();

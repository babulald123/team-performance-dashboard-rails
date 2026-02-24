const charts = {
  daily: null,
  trend: null,
  pie: null,
  employeeDaily: null,
  employeeBar: null
};

const state = {
  timeframe: "daily",
  selectedEmployeeId: null,
  showNonCompliant: false,
  startDate: null,
  endDate: null,
  data: null
};

const csrfToken = document.querySelector("meta[name='csrf-token']")?.content;

if (document.querySelector("[data-dashboard]")) {
  init();
}

async function init() {
  const today = new Date();
  const end = formatDate(today);
  const start = formatDate(new Date(today.getFullYear(), today.getMonth(), 1));
  state.startDate = start;
  state.endDate = end;

  setupFilters();
  setupNavigation();
  setupActions();

  await fetchData();
}

async function fetchData() {
  const url = `/dashboard/data?start_date=${state.startDate}&end_date=${state.endDate}`;
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  const data = await response.json();
  state.data = data;

  if (!state.selectedEmployeeId && data.members.length) {
    state.selectedEmployeeId = data.members[0].id;
  }

  renderDashboard();
}

function renderDashboard() {
  const data = state.data;
  if (!data) return;

  const members = data.members;
  const workingDays = data.meta.working_days || [];
  const latestDate = data.meta.latest_date;
  const latestWorkingDay = workingDays[workingDays.length - 1] || latestDate;
  const submissions = data.submissions || [];

  const best = members.find((m) => m.id === data.summary.best_performer_id) || members[0];
  const topStreak = members.find((m) => m.id === data.summary.top_streak_id) || members[0];

  if (!state.selectedEmployeeId && best) {
    state.selectedEmployeeId = best.id;
  }

  document.getElementById("teamCount").textContent = members.length;
  document.getElementById("lastSync").textContent = formatDisplayDate(latestDate);

  document.getElementById("kpiTotalMembers").textContent = members.length;
  document.getElementById("kpiToday").textContent = `${data.summary.todays_count} / ${members.length}`;
  document.getElementById("todayLabel").textContent = latestWorkingDay
    ? `Latest: ${formatDisplayDate(latestWorkingDay)}`
    : "Latest: --";
  document.getElementById("kpiBest").textContent = best?.name || "--";
  document.getElementById("bestScore").textContent = best ? `Score ${best.performance_score.toFixed(1)}` : "Score --";
  document.getElementById("kpiNonCompliant").textContent = data.summary.non_compliant_ids.length;
  document.getElementById("kpiTeamRate").textContent = `${data.summary.team_rate.toFixed(1)}%`;
  document.getElementById("kpiStreak").textContent = topStreak ? `${topStreak.streak} days` : "--";
  document.getElementById("streakOwner").textContent = topStreak?.name || "--";

  updateEmployeeFilter(members);
  updateCharts(members, submissions, workingDays, latestWorkingDay);
  updateLeaderboard(members);
  updateEmployeeView(members, submissions, workingDays);
  updateAdminSummary(members, data.summary);
  updateSettingsMeta(data.meta);
}

function updateEmployeeFilter(members) {
  const employeeFilter = document.getElementById("employeeFilter");
  if (!employeeFilter) return;

  const current = employeeFilter.value;
  employeeFilter.innerHTML = "";

  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = "All Employees";
  employeeFilter.appendChild(allOption);

  members
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((member) => {
      const option = document.createElement("option");
      option.value = member.id;
      option.textContent = member.name;
      employeeFilter.appendChild(option);
    });

  employeeFilter.value = state.selectedEmployeeId || current || "";
}

function updateCharts(members, submissions, workingDays, latestWorkingDay) {
  const dailyData = members.map((member) =>
    submissions.some((row) => row.team_member_id === member.id && row.submitted_on === latestWorkingDay) ? 1 : 0
  );

  const labelEl = document.getElementById("dailyChartLabel");
  labelEl.textContent = latestWorkingDay
    ? `Latest working day: ${formatDisplayDate(latestWorkingDay)}`
    : "No working days";

  if (charts.daily) charts.daily.destroy();
  charts.daily = new Chart(document.getElementById("dailyChart"), {
    type: "bar",
    data: {
      labels: members.map((m) => m.name.split(" ")[0]),
      datasets: [{ label: "Submission", data: dailyData, backgroundColor: "#1d4ed8" }]
    },
    options: {
      responsive: true,
      scales: { y: { beginAtZero: true, max: 1, ticks: { stepSize: 1 } } },
      plugins: { legend: { display: false } }
    }
  });

  const trend = buildTrend(submissions, workingDays, members.length, state.timeframe);
  document.getElementById("trendLabel").textContent = `${capitalize(state.timeframe)} view`;

  if (charts.trend) charts.trend.destroy();
  charts.trend = new Chart(document.getElementById("trendChart"), {
    type: "line",
    data: {
      labels: trend.labels,
      datasets: [
        {
          label: "Submission %",
          data: trend.values,
          borderColor: "#0ea5a4",
          backgroundColor: "rgba(14, 165, 164, 0.2)",
          tension: 0.3,
          fill: true
        }
      ]
    },
    options: { responsive: true, scales: { y: { beginAtZero: true, max: 100 } } }
  });

  const possible = workingDays.length * members.length;
  const submittedCount = submissions.length;
  const missed = possible - submittedCount;

  if (charts.pie) charts.pie.destroy();
  charts.pie = new Chart(document.getElementById("pieChart"), {
    type: "pie",
    data: {
      labels: ["Submitted", "Missed"],
      datasets: [{ data: [submittedCount, missed], backgroundColor: ["#10b981", "#ef4444"] }]
    },
    options: { responsive: true }
  });
}

function updateLeaderboard(members) {
  const body = document.getElementById("leaderboardBody");
  const filtered = state.showNonCompliant
    ? members.filter((m) => m.submission_rate < 70)
    : members;

  const sorted = [...filtered].sort((a, b) => b.performance_score - a.performance_score);
  body.innerHTML = "";

  sorted.forEach((person, index) => {
    const status = person.submission_rate >= 90 ? "Excellent" : person.submission_rate >= 70 ? "Moderate" : "Poor";
    const statusClass = status === "Excellent" ? "good" : status === "Moderate" ? "warn" : "bad";

    const row = document.createElement("tr");
    row.className = `${index < 3 ? "row-highlight" : ""} row-animate`;
    row.style.animationDelay = `${index * 60}ms`;
    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${person.name}</td>
      <td>${person.weekly_rate.toFixed(1)}%</td>
      <td>${person.monthly_rate.toFixed(1)}%</td>
      <td>${person.consistency_score.toFixed(0)}%</td>
      <td>${person.streak}d</td>
      <td>${person.performance_score.toFixed(1)}</td>
      <td><span class="pill ${statusClass}">${status}</span></td>
    `;

    row.addEventListener("click", () => {
      state.selectedEmployeeId = person.id;
      document.getElementById("employeeFilter").value = person.id;
      switchView("employee");
      renderDashboard();
    });

    body.appendChild(row);
  });
}

function updateEmployeeView(members, submissions, workingDays) {
  const selected = members.find((m) => m.id === Number(state.selectedEmployeeId)) || members[0];
  if (!selected) return;

  document.getElementById("employeeName").textContent = selected.name;
  document.getElementById("employeeRole").textContent = selected.role || "Role not set";
  document.getElementById("employeeEmail").textContent = selected.email || "--";
  document.getElementById("employeeScore").textContent = selected.performance_score.toFixed(1);
  document.getElementById("employeeSubmissionRate").textContent = `${selected.submission_rate.toFixed(1)}%`;
  document.getElementById("employeeMissed").textContent = `${workingDays.length - selected.submitted_dates.length}`;
  document.getElementById("employeeWordCount").textContent = `${Math.round(selected.word_count_avg || 0)} words`;
  document.getElementById("employeeLongestStreak").textContent = `${selected.streak} days`;
  document.getElementById("employeeAvatar").textContent = initials(selected.name);

  renderHeatmap(selected, workingDays);
  renderEmployeeCharts(selected, submissions, workingDays);
  renderTimeline(selected, submissions);
}

function updateAdminSummary(members, summary) {
  const momentumEl = document.getElementById("summaryMomentum");
  if (!momentumEl) return;

  const momentumValue = summary.team_rate >= 90 ? "Strong" : summary.team_rate >= 75 ? "Stable" : "Needs lift";
  const riskValue = summary.non_compliant_ids.length <= 1 ? "Low" : summary.non_compliant_ids.length <= 3 ? "Medium" : "High";

  momentumEl.textContent = `${momentumValue} ${summary.team_rate.toFixed(1)}%`;
  document.getElementById("summaryRisk").textContent = `${riskValue} (${summary.non_compliant_ids.length} members)`;
  document.getElementById("summaryCoverage").textContent = `${summary.todays_count} updates today`;
  const avgWords = average(members.map((m) => m.word_count_avg || 0));
  document.getElementById("summaryQuality").textContent = avgWords ? `${Math.round(avgWords)} words` : "N/A";

  const statusEl = document.getElementById("summaryStatus");
  if (statusEl) {
    const status = summary.team_rate >= 85 ? "Healthy" : summary.team_rate >= 70 ? "Watch" : "At Risk";
    statusEl.textContent = status;
    statusEl.className = `status-pill ${summary.team_rate >= 85 ? "good" : summary.team_rate >= 70 ? "warn" : "bad"}`;
  }

  const coverageBadge = document.getElementById("summaryCoverageBadge");
  if (coverageBadge) {
    coverageBadge.textContent = `${summary.todays_count} submitted`;
  }

  const insights = document.getElementById("adminInsights");
  const topThree = [...members]
    .sort((a, b) => b.performance_score - a.performance_score)
    .slice(0, 3)
    .map((p) => p.name)
    .join(", ");

  const nonCompliantNames = members
    .filter((m) => summary.non_compliant_ids.includes(m.id))
    .map((m) => m.name)
    .join(", ") || "All members compliant";

  const items = [
    `Top performers this period: ${topThree}.`,
    `Non-compliant members: ${nonCompliantNames}.`,
    `Average consistency score is ${average(members.map((m) => m.consistency_score)).toFixed(0)}%.`,
    `Longest active streak held by ${members.find((m) => m.id === summary.top_streak_id)?.name || "--"}.`
  ];

  insights.innerHTML = "";
  items.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    insights.appendChild(li);
  });

  const watchlist = document.getElementById("adminWatchlist");
  if (watchlist) {
    watchlist.innerHTML = "";
    const flagged = members.filter((m) => summary.non_compliant_ids.includes(m.id));
    if (flagged.length === 0) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = "All members compliant";
      watchlist.appendChild(chip);
    } else {
      flagged.forEach((member) => {
        const chip = document.createElement("span");
        chip.className = "chip warn";
        chip.textContent = member.name;
        watchlist.appendChild(chip);
      });
    }
  }

  const syncStatus = document.getElementById("adminSyncStatus");
  if (syncStatus && state.data?.meta?.latest_date) {
    syncStatus.textContent = `Last sync ${formatDisplayDate(state.data.meta.latest_date)}`;
  }
}

function renderHeatmap(member, workingDays) {
  const lastDays = workingDays.slice(-56);
  const heatmap = document.getElementById("heatmap");
  heatmap.innerHTML = "";

  lastDays.forEach((day) => {
    const submissions = member.submitted_dates.includes(day);
    const intensity = submissions ? 2 : 0;
    const cell = document.createElement("span");
    cell.className = `heat level-${intensity}`;
    cell.title = `${formatDisplayDate(day)}: ${submissions ? "Submitted" : "Missed"}`;
    heatmap.appendChild(cell);
  });
}

function renderEmployeeCharts(member, submissions, workingDays) {
  const dailySeries = workingDays.map((day) => (member.submitted_dates.includes(day) ? 1 : 0));

  if (charts.employeeDaily) charts.employeeDaily.destroy();
  charts.employeeDaily = new Chart(document.getElementById("employeeDailyChart"), {
    type: "line",
    data: {
      labels: workingDays.map((day) => formatShortDate(day)),
      datasets: [
        {
          label: "Submissions",
          data: dailySeries,
          borderColor: "#1d4ed8",
          backgroundColor: "rgba(29, 78, 216, 0.2)",
          fill: true,
          tension: 0.2
        }
      ]
    },
    options: { responsive: true, scales: { y: { beginAtZero: true, max: 1 } }, plugins: { legend: { display: false } } }
  });

  const timeframe = state.timeframe;
  const buckets = buildPeriodTotals(member.id, submissions, timeframe);
  const label = timeframe === "monthly" ? "Monthly" : timeframe === "yearly" ? "Yearly" : "Weekly";
  const color = timeframe === "monthly" ? "#f59e0b" : timeframe === "yearly" ? "#8b5cf6" : "#0ea5a4";

  if (charts.employeeBar) charts.employeeBar.destroy();
  charts.employeeBar = new Chart(document.getElementById("employeeBarChart"), {
    type: "bar",
    data: {
      labels: buckets.labels.slice(-6),
      datasets: [{ label, data: buckets.values.slice(-6), backgroundColor: color }]
    },
    options: { responsive: true, scales: { y: { beginAtZero: true } } }
  });
}

function renderTimeline(member, submissions) {
  const timeline = document.getElementById("employeeTimeline");
  const rows = submissions
    .filter((row) => row.team_member_id === member.id)
    .sort((a, b) => b.submitted_on.localeCompare(a.submitted_on))
    .slice(0, 5);

  timeline.innerHTML = "";
  rows.forEach((item) => {
    const div = document.createElement("div");
    div.className = "timeline-item";
    div.innerHTML = `
      <strong>${formatDisplayDate(item.submitted_on)}</strong>
      <span>${item.project_name || ""}</span>
      <span>${item.today_task || ""}</span>
    `;
    timeline.appendChild(div);
  });

  if (!rows.length) {
    timeline.innerHTML = "<p class=\"muted\">No submissions in selected range.</p>";
  }
}

function setupFilters() {
  const startInput = document.getElementById("startDate");
  const endInput = document.getElementById("endDate");
  startInput.value = state.startDate;
  endInput.value = state.endDate;

  startInput.addEventListener("change", () => {
    state.startDate = startInput.value;
    if (state.startDate > state.endDate) {
      state.endDate = state.startDate;
      endInput.value = state.endDate;
    }
    fetchData();
  });

  endInput.addEventListener("change", () => {
    state.endDate = endInput.value;
    alignDateRangeToTimeframe();
    fetchData();
  });

  document.querySelectorAll("#timeframeToggle button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#timeframeToggle button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.timeframe = btn.dataset.range;
      alignDateRangeToTimeframe();
      fetchData();
    });
  });

  const employeeFilter = document.getElementById("employeeFilter");
  employeeFilter.addEventListener("change", () => {
    state.selectedEmployeeId = employeeFilter.value ? Number(employeeFilter.value) : null;
    if (state.selectedEmployeeId) {
      switchView("employee");
    }
    renderDashboard();
  });

  const nonCompliantToggle = document.getElementById("nonCompliantToggle");
  nonCompliantToggle.addEventListener("click", () => {
    state.showNonCompliant = !state.showNonCompliant;
    nonCompliantToggle.textContent = state.showNonCompliant ? "On" : "Off";
    renderDashboard();
  });
}

function setupNavigation() {
  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;
      if (!view) return;
      switchView(view);
    });
  });
}

function setupActions() {
  const themeSwitch = document.getElementById("themeSwitch");
  if (themeSwitch) {
    themeSwitch.addEventListener("click", () => {
      document.body.classList.toggle("theme-dark");
      const isDark = document.body.classList.contains("theme-dark");
      themeSwitch.textContent = isDark ? "Dark" : "Light";
    });
  }

  const downloadPdf = document.getElementById("downloadPdf");
  if (downloadPdf) {
    downloadPdf.addEventListener("click", () => window.print());
  }

  const exportCsvBtn = document.getElementById("exportCsv");
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", () => exportCsv());
  }

  const sendAll = document.getElementById("sendAllReminders");
  if (sendAll) {
    sendAll.addEventListener("click", () => triggerReminder());
  }

  const sendSingle = document.getElementById("sendSingleReminder");
  if (sendSingle) {
    sendSingle.addEventListener("click", () => {
      if (!state.selectedEmployeeId) return;
      triggerReminder(state.selectedEmployeeId);
    });
  }

  const sidebarReminder = document.getElementById("simulateReminder");
  if (sidebarReminder) {
    sidebarReminder.addEventListener("click", () => triggerReminder());
  }

  document.querySelectorAll("[data-toast]").forEach((button) => {
    button.addEventListener("click", () => showToast(button.dataset.toast));
  });
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  const target = document.getElementById(`${viewName}-view`);
  if (target) target.classList.add("active");

  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  const filters = document.querySelector(".filters");
  if (filters) {
    filters.style.display = viewName === "overview" || viewName === "employee" ? "grid" : "none";
  }
}

function alignDateRangeToTimeframe() {
  const startInput = document.getElementById("startDate");
  const endInput = document.getElementById("endDate");
  const endDate = parseDate(state.endDate);

  if (state.timeframe === "monthly") {
    state.startDate = formatDate(new Date(endDate.getFullYear(), endDate.getMonth(), 1));
  } else if (state.timeframe === "yearly") {
    state.startDate = formatDate(new Date(endDate.getFullYear(), 0, 1));
  } else if (state.timeframe === "weekly") {
    state.startDate = formatDate(getWeekStart(endDate));
  }

  if (state.startDate > state.endDate) {
    state.startDate = state.endDate;
  }

  startInput.value = state.startDate;
  endInput.value = state.endDate;
}

function buildTrend(submissions, workingDays, memberCount, timeframe) {
  const totals = new Map();
  const submitted = new Map();

  workingDays.forEach((day) => {
    const key = periodKey(day, timeframe);
    if (!totals.has(key.label)) totals.set(key.label, { total: 0, date: key.date });
    totals.get(key.label).total += memberCount;
  });

  submissions.forEach((row) => {
    const key = periodKey(row.submitted_on, timeframe);
    submitted.set(key.label, (submitted.get(key.label) || 0) + 1);
  });

  const sorted = Array.from(totals.entries()).sort((a, b) => a[1].date - b[1].date);
  return {
    labels: sorted.map((entry) => entry[0]),
    values: sorted.map((entry) => {
      const total = entry[1].total;
      const count = submitted.get(entry[0]) || 0;
      return total ? (count / total) * 100 : 0;
    })
  };
}

function buildPeriodTotals(memberId, submissions, timeframe) {
  const buckets = new Map();
  submissions
    .filter((row) => row.team_member_id === memberId)
    .forEach((row) => {
      const key = periodKey(row.submitted_on, timeframe);
      if (!buckets.has(key.label)) buckets.set(key.label, { count: 0, date: key.date });
      buckets.get(key.label).count += 1;
    });

  const sorted = Array.from(buckets.entries()).sort((a, b) => a[1].date - b[1].date);
  return { labels: sorted.map((entry) => entry[0]), values: sorted.map((entry) => entry[1].count) };
}

function periodKey(dateString, timeframe) {
  const date = parseDate(dateString);
  if (timeframe === "weekly") {
    const monday = getWeekStart(date);
    return { label: formatShortDate(monday), date: monday };
  }
  if (timeframe === "monthly") {
    const label = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { label, date: new Date(date.getFullYear(), date.getMonth(), 1) };
  }
  if (timeframe === "yearly") {
    const label = `${date.getFullYear()}`;
    return { label, date: new Date(date.getFullYear(), 0, 1) };
  }
  return { label: formatShortDate(date), date };
}

function getWeekStart(date) {
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + diff);
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDate(value) {
  if (!value) return new Date();
  const parts = value.toString().split("-");
  if (parts.length === 3) {
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  return new Date(value);
}

function formatDisplayDate(value) {
  if (!value) return "--";
  const date = parseDate(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatShortDate(value) {
  const date = value instanceof Date ? value : parseDate(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, val) => sum + (Number.isFinite(val) ? val : 0), 0) / values.length;
}

function initials(name) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function exportCsv() {
  const data = state.data;
  if (!data) return;
  const rows = [["Name", "Email", "Submission Rate", "Consistency", "Weekly %", "Monthly %", "Streak", "Score"]];
  data.members.forEach((person) => {
    rows.push([
      person.name,
      person.email,
      person.submission_rate.toFixed(1),
      person.consistency_score.toFixed(0),
      person.weekly_rate.toFixed(1),
      person.monthly_rate.toFixed(1),
      person.streak,
      person.performance_score.toFixed(1)
    ]);
  });

  const csvContent = rows.map((row) => row.join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "team-performance-summary.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function triggerReminder(memberId) {
  if (memberId) {
    const email = findMemberEmail(memberId);
    if (!email) {
      showToast("No email found for this user.");
      return;
    }
  }

  const payload = memberId ? { email: findMemberEmail(memberId) } : {};
  const response = await fetch("/dashboard/reminders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify(payload)
  });

  if (response.ok) {
    showToast("Reminder triggered");
  } else {
    const json = await response.json().catch(() => ({}));
    showToast(json.message || "Reminder failed");
  }
}

function findMemberEmail(memberId) {
  const member = state.data.members.find((m) => m.id === memberId);
  return member?.email;
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2400);
}

function updateSettingsMeta(meta) {
  const lastSyncEl = document.getElementById("settingsLastSync");
  if (lastSyncEl && meta?.latest_date) {
    lastSyncEl.textContent = formatDisplayDate(meta.latest_date);
  }
}

$(document).ready(function() {
    // --- Application State & Constants ---
    const STORAGE_KEY = "expense_tracker_state_v1";
    const CATEGORIES = ["Food", "Transport", "Entertainment", "Rent", "Other"];
    const CATEGORY_COLORS = ["#2563eb", "#0d9488", "#7c3aed", "#d97706", "#64748b"];

    let state = {
        budget: 0,
        expenses: [],
        activeFilter: "All",
    };

    let categoryChart = null;
    let lastAddedId = null;
    let lastAlertLevel = "none";
    
    // --- localStorage ---
    function saveState() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({budget: state.budget, expenses: state.expenses, activeFilter: state.activeFilter}));
    }

    function loadState() {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;

        try {
            const parsed = JSON.parse(raw);
            state.budget = Number(parsed.budget) || 0;
            state.expenses = Array.isArray(parsed.expenses) ? parsed.expenses : [];
        } catch (err) {
            console.error("Failed to parse saved tracker data:", err);
        }
    }

    // --- Formatting & Calculations ---
    function formatCurrency(value) {
        const sign = value < 0 ? "-" : "";
        return `${sign}€${Math.abs(value) .toFixed(2)}`;
    }

    function getCategoryTotals() {
        const totals = {
            Food: 0,
            Transport: 0,
            Rent: 0,
            Entertainment: 0,
            Other: 0,
        };

        state.expenses.forEach((item) => {
            if (Object.prototype.hasOwnProperty.call(totals, item.category)) {
                totals[item.category] += item.amount;
            } else {
                totals.Other += item.amount;
            }
        });

        return totals;
    }

    // --- Chart.js Setup & Live Sync ---
    function initChart() {
        const ctx = document.getElementById("category-chart") .getContext("2d");

        categoryChart = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: CATEGORIES,
                datasets: [
                    {
                        data: [0, 0, 0, 0, 0],
                        backgroundColor: CATEGORY_COLORS,
                        borderWidth: 2,
                        borderColor: "#ffffff",
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: "bottom",
                    },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                const amount = context.parsed || 0;
                                return `${context.label}: ${formatCurrency(amount)}`;
                            },
                        },
                    },
                },
            },
        });
    }

    function updateChart(categoryTotals) {
        if (!categoryChart) return;
        categoryChart.data.datasets[0].data = CATEGORIES.map(
            (cat) => categoryTotals[cat]
        );
        categoryChart.update();
    }

    // --- Rendering & Animations ---
    function animateElement($el, animationClass) {
        $el.removeClass(`animate__animated ${animationClass}`);
        void $el[0].offsetWidth;
        $el.allClass(`animate__animated ${animationClass}`);
    }

    function renderSummaryAndAlerts(totalSpent) {
        const remaining = state.budget - totalSpent;

        $("#total-budget").text(formatCurrency(state.budget));
        $("#total-spent").text(formatCurrency(totalSpent));
        $("#remaining-budget").text(formatCurrency(remaining)).removeClass("status-safe status-warning status-danger");

        const $alert = $("#budget-alert");
        $alert.removeClass("alert-warning alert-danger");

        if (state.budget <= 0) {
            $alert.addClass("hidden").text("");
            lastAlertLevel = "none";
            return;
        }

        const ratio = totalSpent / state.budget;

        if (ratio >= 1) {
            $("#remaining-budget").addClass("status-danger");
            $alert 
                .removeClass("hidden")
                .addClass("alert-danger")
                .text(`Over budget by ${formatCurrency(Math.abs(remaining))}. Consider cutting back or adjusting your cap.`);
            if (lastAlertLevel !== "danger") {
                animateElement($alert, "animate__headShake");
            }
            lastAlertLevel = "danger";
        } else if (ratio >= 0.8) {
            $("#remaining-budget").addClass("status-warning");
            const pct = Math.round(ratio * 100);
            $alert 
                .removeClass("hidden")
                .addClass("alert-warning")
                .text(`Heads up: you have used ${pct}% of your budget (${formatCurrency(remaining)} remaining).`);
            if (lastAlertLevel !== "warning") {
                animateElement($alert, "animate__fadeIn");
            }
            lastAlertLevel = "warning";
        } else {
            $("#remaining-budget").addClass("status-safe");
            $alert.addClass("hidden").text("");
            lastAlertLevel = "none";
        }
    }

    function renderExpenseList() {
        const $list = $("#expense-list");
        $list.empty();

        const visibleExpenses = 
            state.activeFilter === "All" ? state.expenses : state.expenses.filter((item) => item.category === state.activeFilter);
        if (visibleExpenses.length === 0) {
            $("#empty-state").removeClass("hidden");
            return;
        }

        $("#empty-state").addClass("hidden");

        visibleExpenses.forEach((item) => {
            const $row = $("<tr>").attr("data-id", item.id);

            // --- Animate newly added row with Animate.css
            if (item.id === lastAddedId) {
                $row.addClass("animate__animated animate__fadeInDown");
            }

            $("<td>").text(item.date).appendTo($row);
            $("<td>").text(item.title).appendTo($row);
            $("<td>").text(item.category).appendTo($row);
            $("<td>").addClass("num-col").text(formatCurrency(item.amount)).appendTo($row);

            const $deleteBtn = $("<button>").attr("type", "button").addClass("btn-delete").text("Delete");

            $("<td>").addClass("action-col").append($deleteBtn).appendTo($row);
            $list.append($row);
        });

        lastAddedId = null;
    }

    function renderApp() {
        const categoryTotals = getCategoryTotals();
        const totalSpent = Object.values(categoryTotals).reduce((sum, val) => sum + val, 0);

        renderSummaryAndAlerts(totalSpent);
        renderExpenseList();
        updateChart(categoryTotals);
    }

    // --- jQuery Event handlers ---
    $("#save-budget-btn").on("click", function() {
        const val = parseFloat($("#budget-input").val());
        if (isNaN(val) || val < 0) {
            $("#budget-input").val(state.budget > 0 ? state.budget : "");
            return;
        }

        state.budget = Math.round(val * 100) / 100;
        saveState();
        renderApp();
    });

    $("#expense-form").on("submit", function (e) {
        e.preventDefault();

        const title = $("#expense-title").val().trim();
        const amount = parseFloat($("#expense-amount").val());
        const date = $("#expense-date").val();
        const category = $("#expense-category").val();
        const $error = $("#form-error");

        if (!title || isNaN(amount) || amount <= 0 || !date || !category) {
            $error .text("Please enter a valid title, positive amount, date and category.").removeClass("hidden");
            animateElement($error, "animate__shakeX");
            return;
        }

        $error.addClass("hidden").text("");

        const newExpense = {
            id: Date.now().toString(),
            title,
            amount: Math.round(amount * 100) / 100,
            category,
            date,
        };

        state.expenses.unshift(newExpense);
        lastAddedId = newExpense.id;

        saveState();
        renderApp();

        // --- Reset inputs while keeping today's date convenient ---
        $("#expense-title").val("");
        $("#expense-amount").val("");
        $("#expense-date").val("");
        $("#expense-category").val("");
    });

    // --- Event delegation for dynamically created delete buttons ---
    $("#expense-list").on("click", ".btn-delete", function () {
        const $row = $(this).closest("tr");
        const id = String($row.data("id"));

        $row.addClass("animate__animated animate__fadeOut");
        setTimeout(() => {
            state.expenses = state.expenses.filter((item) => item.id !== id);
            saveState();
            renderApp();
        }, 250);
    });

    $(".filter-btn").on("click", function () {
        $(".filter-btn").removeClass("active");
        $(this).addClass("active");
        state.activeFilter = $(this).data("category");
        renderExpenseList();
    });

    // --- Boot Application ---
    loadState();
    if (state.bidget > 0) {
        $("#budget-input").val(state.budget);
    }
    $("#expense-date").val(new Date().toISOString().split("T")[0]);
    initChart();
    renderApp();
});
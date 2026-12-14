// Updated 2026-07-07
(() => {
const analyticsContainer = document.getElementById("analytics-container");
const analyticsRange = document.getElementById("analytics-range");
const analyticsFilter = document.getElementById("analytics-filter");
const ANALYTICS_LOCALE_STORAGE_KEY = "portfolio.locale";

let currentAnalytics = null;
let activeLocale = localStorage.getItem(ANALYTICS_LOCALE_STORAGE_KEY) || "en";
let localeDictionary = {};
let hasAdminSession = false;
let analyticsRequestId = 0;

const t = (key, fallback) => localeDictionary[key] || fallback;

const renderLoginRequired = () => {
  if (!analyticsContainer) {
    return;
  }

  analyticsContainer.setAttribute("aria-live", "polite");

  analyticsContainer.innerHTML = `
    <div class="analytics-message analytics-message--muted">
      <p>${t("analytics_login_required", activeLocale === "nl" ? "Log in om analytics te bekijken." : "Log in to view analytics.")}</p>
    </div>
  `;
};

const renderLoadingSkeleton = () => {
  if (!analyticsContainer) {
    return;
  }

  analyticsContainer.setAttribute("aria-live", "polite");
  analyticsContainer.innerHTML = `
    <div class="analytics-skeleton-grid" aria-hidden="true">
      <div class="analytics-skeleton-card"></div>
      <div class="analytics-skeleton-card"></div>
      <div class="analytics-skeleton-card"></div>
    </div>
  `;
};

const loadLocaleDictionary = async (locale) => {
  try {
    const response = await fetch(`/assets/i18n/${locale}.json`);
    if (!response.ok) {
      return;
    }

    const dictionary = await response.json();
    if (locale === activeLocale) {
      localeDictionary = dictionary;
    }
  } catch {
    // Ignore translation loading errors and keep fallback text.
  }
};

window.addEventListener("portfolio:locale-changed", (event) => {
  activeLocale = event.detail?.locale || activeLocale;
  localeDictionary = event.detail?.dictionary || localeDictionary;
  if (currentAnalytics) {
    renderAnalytics();
  } else if (!hasAdminSession) {
    renderLoginRequired();
  }
});

const loadAnalytics = async (range = "30d", filter = null) => {
  const requestId = ++analyticsRequestId;
  currentAnalytics = null;
  try {
    renderLoadingSkeleton();
    let url = `/api/admin/analytics?range=${encodeURIComponent(range)}`;
    if (filter) {
      url += `&filter=${encodeURIComponent(filter)}`;
    }

    const response = await fetch(url);
    if (requestId !== analyticsRequestId || !hasAdminSession) {
      return;
    }
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        hasAdminSession = false;
        currentAnalytics = null;
        renderLoginRequired();
        return;
      }

      throw new Error(t("analytics_load_failed_status", activeLocale === "nl"
        ? `Analytics laden mislukt: ${response.status}`
        : `Failed to load analytics: ${response.status}`));
    }

    const data = await response.json();
    if (requestId !== analyticsRequestId || !hasAdminSession) {
      return;
    }
    if (!data.success || !data.analytics) {
      throw new Error(t("analytics_invalid_response", activeLocale === "nl" ? "Ongeldige analytics-respons" : "Invalid analytics response"));
    }

    currentAnalytics = data.analytics;
    renderAnalytics();
  } catch (error) {
    if (requestId !== analyticsRequestId || !hasAdminSession) {
      return;
    }
    currentAnalytics = null;
    const message = error instanceof Error
      ? error.message
      : t("analytics_load_failed", activeLocale === "nl" ? "Analytics laden mislukt" : "Failed to load analytics");
    console.error(message);
    analyticsContainer.innerHTML = `
      <div class="analytics-message analytics-message--error">
        <p>${escapeHtml(message)}</p>
      </div>
    `;
    if (window.toast) {
      window.toast.error(message);
    }
  }
};

const renderBarList = (entries, labelFormatter) => {
  if (!entries.length) {
    return `<p class="analytics-empty">${t("analytics_no_data", activeLocale === "nl" ? "Geen gegevens beschikbaar" : "No data available")}</p>`;
  }

  const maxValue = Math.max(...entries.map(([, value]) => Number(value || 0)), 1);
  return `<div class="analytics-bar-list">${entries
    .map(([label, value]) => {
      const numeric = Number(value || 0);
      const percent = Math.max(2, Math.round((numeric / maxValue) * 100));
      return `<div class="analytics-bar-row">
        <div class="analytics-bar-head">
          <span>${escapeHtml(labelFormatter(label))}</span>
          <strong>${numeric}</strong>
        </div>
        <div class="analytics-bar-track"><div class="analytics-bar-fill" style="width:${percent}%"></div></div>
      </div>`;
    })
    .join("")}</div>`;
};

const renderAnalytics = () => {
  if (!currentAnalytics) {
    return;
  }

  analyticsContainer.setAttribute("aria-live", "off");

  analyticsContainer.innerHTML = `
    <section data-section="summary" class="analytics-section">
      <h3 class="analytics-title">${t("analytics_summary", activeLocale === "nl" ? "Overzicht" : "Summary")}</h3>
      <div class="analytics-summary-grid">
        <div class="card analytics-stat-card"><p class="analytics-stat-label">${t("analytics_total_messages", activeLocale === "nl" ? "Totaal berichten" : "Total Messages")}</p><p data-metric="total" class="analytics-stat-value analytics-stat-value--accent"></p></div>
        <div class="card analytics-stat-card"><p class="analytics-stat-label">${t("analytics_unread", activeLocale === "nl" ? "Ongelezen" : "Unread")}</p><p data-metric="unread" class="analytics-stat-value analytics-stat-value--warning"></p></div>
        <div class="card analytics-stat-card"><p class="analytics-stat-label">${t("analytics_avg_day", activeLocale === "nl" ? "Gem./dag" : "Avg/Day")}</p><p data-metric="avgPerDay" class="analytics-stat-value analytics-stat-value--success"></p></div>
      </div>
    </section>
    <section data-section="daily" class="analytics-section">
      <h3 class="analytics-title">${t("analytics_daily_activity", activeLocale === "nl" ? "Dagelijkse activiteit" : "Daily Activity")} (<span data-range></span>)</h3>
      <div class="card analytics-chart-card" data-chart="daily"></div>
    </section>
    <section data-section="sources">
      <h3 class="analytics-title">${t("analytics_sources", activeLocale === "nl" ? "Berichtbronnen" : "Message Sources")}</h3>
      <div class="card analytics-chart-card" data-chart="sources"></div>
    </section>
  `;

  // Update summary metrics
  const summarySection = analyticsContainer.querySelector('[data-section="summary"]');
  if (summarySection) {
    summarySection.querySelector('[data-metric="total"]').textContent = currentAnalytics.total;
    summarySection.querySelector('[data-metric="unread"]').textContent = currentAnalytics.unread;
    summarySection.querySelector('[data-metric="avgPerDay"]').textContent = currentAnalytics.avgMessagesPerDay;
  }

  // Update time range label
  const rangeSpan = analyticsContainer.querySelector('[data-range]');
  if (rangeSpan) {
    rangeSpan.textContent = currentAnalytics.timeRange;
  }

  // Update daily chart
  const dailyChartContainer = analyticsContainer.querySelector('[data-chart="daily"]');
  if (dailyChartContainer) {
    const dailyEntries = Object.entries(currentAnalytics.dailyTotals || {}).sort(([a], [b]) => a.localeCompare(b));
    dailyChartContainer.innerHTML = renderBarList(dailyEntries, (label) => label);
  }

  // Update source chart
  const sourceChartContainer = analyticsContainer.querySelector('[data-chart="sources"]');
  if (sourceChartContainer) {
    const sourceEntries = Object.entries(currentAnalytics.sourceBreakdown || {}).sort(([, a], [, b]) => b - a);
    sourceChartContainer.innerHTML = renderBarList(sourceEntries, (label) => (
      label === "direct"
        ? t("analytics_direct", activeLocale === "nl" ? "Direct / Geen verwijzer" : "Direct / No Referrer")
        : label
    ));
  }
};

if (analyticsContainer && analyticsRange && analyticsFilter) {
  renderLoginRequired();
  loadLocaleDictionary(activeLocale).finally(() => {
    if (!hasAdminSession) {
      renderLoginRequired();
    }
  });

  window.addEventListener("admin:session-changed", (event) => {
    hasAdminSession = Boolean(event.detail?.authenticated);
    if (!hasAdminSession) {
      analyticsRequestId += 1;
      currentAnalytics = null;
      renderLoginRequired();
      return;
    }

    loadAnalytics(analyticsRange.value || "30d", analyticsFilter.value || null);
  });

  analyticsRange.addEventListener("change", (e) => {
    if (!hasAdminSession) {
      renderLoginRequired();
      return;
    }

    const filter = analyticsFilter.value || null;
    loadAnalytics(e.target.value, filter);
  });

  analyticsFilter.addEventListener("change", (e) => {
    if (!hasAdminSession) {
      renderLoginRequired();
      return;
    }

    const range = analyticsRange.value || "30d";
    loadAnalytics(range, e.target.value || null);
  });
}

})();


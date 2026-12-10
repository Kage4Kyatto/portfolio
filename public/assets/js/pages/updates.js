(() => {
  const REPOSITORY = "Kage4Kyatto/portfolio";
  const API_URL = `https://api.github.com/repos/${REPOSITORY}/commits?per_page=5`;
  const HISTORY_URL = `https://github.com/${REPOSITORY}/commits/main`;
  const feed = document.getElementById("recent-commits");
  const status = document.getElementById("recent-commits-status");
  const latestCommitDate = document.getElementById("latest-commit-date");

  if (!feed || !status) {
    return;
  }

  let state = "loading";
  let commits = [];
  let dictionary = {};

  const translated = (key, fallback) => dictionary[key] || fallback;

  const renderStatus = () => {
    const messages = {
      loading: ["updates_commits_loading", "Loading recent commits..."],
      empty: ["updates_commits_empty", "No recent commits were found."],
      error: ["updates_commits_error", "Couldn't load the latest commits."]
    };
    const [key, fallback] = messages[state] || messages.loading;

    status.replaceChildren(document.createTextNode(translated(key, fallback)));
    status.hidden = state === "ready";

    if (state === "error") {
      status.append(document.createTextNode(" "));
      const historyLink = document.createElement("a");
      historyLink.href = HISTORY_URL;
      historyLink.target = "_blank";
      historyLink.rel = "noopener noreferrer";
      historyLink.textContent = translated("updates_commits_github_link", "View commit history on GitHub.");
      status.append(historyLink);
    }
  };

  const renderCommits = () => {
    const locale = document.documentElement.lang || "en";
    const formatter = new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: "UTC"
    });

    feed.replaceChildren(...commits.map((commit) => {
      const article = document.createElement("article");
      article.className = "card";

      const dateLabel = document.createElement("span");
      dateLabel.className = "tag";
      const time = document.createElement("time");
      time.dateTime = commit.date;
      time.textContent = formatter.format(new Date(commit.date));
      dateLabel.append(time);

      const heading = document.createElement("h3");
      const link = document.createElement("a");
      link.href = `https://github.com/${REPOSITORY}/commit/${encodeURIComponent(commit.sha)}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = commit.title;
      heading.append(link);

      article.append(dateLabel, heading);
      return article;
    }));
    feed.setAttribute("aria-busy", "false");
  };

  const renderLatestCommitDate = () => {
    if (!latestCommitDate) {
      return;
    }

    if (!commits.length) {
      latestCommitDate.textContent = translated(
        "updates_live_note",
        "Latest commits refresh when you visit this page."
      );
      return;
    }

    const date = new Date(commits[0].date);
    const locale = document.documentElement.lang || "en";
    const formatter = new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeZone: "UTC"
    });
    latestCommitDate.textContent = `${translated("updates_date_label", "Updated")} ${formatter.format(date)}`;

    const metadata = document.querySelector('meta[name="last-updated"]');
    if (metadata) {
      metadata.setAttribute("content", date.toISOString().slice(0, 10));
    }
  };

  window.addEventListener("portfolio:locale-changed", (event) => {
    dictionary = event.detail?.dictionary || {};
    if (state === "ready") {
      renderCommits();
    }
    renderLatestCommitDate();
    renderStatus();
  });

  renderLatestCommitDate();
  renderStatus();

  const controller = new AbortController();
  const requestTimeout = window.setTimeout(() => controller.abort(), 8000);

  fetch(API_URL, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-cache",
    signal: controller.signal
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`GitHub returned HTTP ${response.status}`);
      }
      return response.json();
    })
    .then((payload) => {
      if (!Array.isArray(payload)) {
        throw new Error("GitHub returned an invalid commit list.");
      }

      commits = payload.slice(0, 5).map((entry) => {
        const sha = String(entry.sha || "").trim();
        const title = String(entry.commit?.message || "").split(/\r?\n/, 1)[0].trim();
        const date = String(entry.commit?.committer?.date || entry.commit?.author?.date || "").trim();

        if (!/^[a-f0-9]{7,40}$/i.test(sha) || !title || !Number.isFinite(Date.parse(date))) {
          throw new Error("GitHub returned an invalid commit.");
        }

        return { sha, title, date };
      });

      state = commits.length ? "ready" : "empty";
      renderCommits();
      renderLatestCommitDate();
      renderStatus();
    })
    .catch((error) => {
      console.error("Unable to load recent GitHub commits.", error);
      state = "error";
      feed.setAttribute("aria-busy", "false");
      renderLatestCommitDate();
      renderStatus();
    })
    .finally(() => window.clearTimeout(requestTimeout));
})();

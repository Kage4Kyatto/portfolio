(() => {
  const REPOSITORY = "Kage4Kyatto/portfolio";
  const HISTORY_URL = `https://github.com/${REPOSITORY}/commits/main`;
  const feed = document.getElementById("recent-commits");
  const status = document.getElementById("recent-commits-status");

  if (!feed || !status) {
    return;
  }

  let state = "loading";
  let commits = [];
  let dictionary = window.portfolioLocaleData?.dictionary || {};

  const translated = (key, fallback) => dictionary[key] || fallback;

  const renderStatus = () => {
    const messages = {
      loading: ["updates_commits_loading", "Loading recent commits..."],
      empty: ["updates_commits_empty", "No recent commits were found."],
      error: ["updates_commits_error", "Couldn't load the latest commits."],
      stale: ["updates_commits_stale", "Showing saved commits; the latest refresh failed."]
    };
    const [key, fallback] = messages[state] || messages.loading;

    status.replaceChildren(document.createTextNode(translated(key, fallback)));
    status.hidden = state === "ready";

    if (state === "error" || state === "stale") {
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

  const applyFeed = (snapshot) => {
    state = snapshot?.state || "error";
    commits = Array.isArray(snapshot?.commits) ? snapshot.commits : [];

    if (commits.length) {
      renderCommits();
    } else {
      feed.replaceChildren();
      feed.setAttribute("aria-busy", state === "loading" ? "true" : "false");
    }

    renderStatus();
  };

  window.addEventListener("portfolio:commit-feed-updated", (event) => {
    applyFeed(event.detail);
  });

  window.addEventListener("portfolio:locale-changed", (event) => {
    dictionary = event.detail?.dictionary || {};
    if (commits.length) {
      renderCommits();
    }
    renderStatus();
  });

  applyFeed(window.portfolioCommitFeed || { state: "loading", commits: [] });
})();

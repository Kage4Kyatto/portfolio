## Start with a consistent foundation

A portfolio tends to grow one page at a time. If every page carries its own copy of the header and footer, small design changes quickly become repetitive work. I keep those shared pieces in canonical templates and use a script to synchronize them across the public pages. That gives the site one source for navigation and footer content, plus a check that catches pages that drift out of sync.

The pages themselves stay lightweight: HTML for structure, CSS for presentation, and JavaScript for features that benefit from it. The Node.js server handles the API-backed parts of the site. This keeps the portfolio readable as a website while still letting it demonstrate full-stack work.

## Let commit history keep the site current

The Updates page reads recent public commits from GitHub. The same feed can supply the latest change date shown across the site, so a normal push updates the visible date without editing every page by hand. A small browser cache avoids repeated requests, and the Updates page refreshes the feed when it is revisited.

The idea is not to make every piece of content automatic. Project descriptions and articles still need a human decision. Automation is most useful for facts that already exist elsewhere, such as the repository's commit history.

```js
const response = await fetch(commitsUrl, {
  headers: { Accept: "application/vnd.github+json" },
  cache: "no-cache"
});

if (!response.ok) {
  throw new Error(`GitHub returned HTTP ${response.status}`);
}
```

## Keep the workflow checkable

Scripts handle repeatable work, while tests check that the result still behaves as expected. For example, the shared-shell check compares every page with the canonical templates, and browser tests cover visitor-facing navigation and updates.

That division has made maintenance calmer: automation does the repetitive synchronization, and tests make regressions visible before they reach the site.

## What I would improve next

The next step is to keep improving the content itself: explain why a feature exists, show the trade-offs, and link each write-up to the project or code that inspired it.

You can browse the [portfolio source code](https://github.com/Kage4Kyatto/portfolio) or return to the [projects page](/projects.html).

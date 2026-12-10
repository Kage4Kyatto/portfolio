## Test the action a visitor takes

It is easy for a test to pass while the page is still confusing or broken for a person. I try to test the visible result of an action: after clicking a project, can I get back to the list? After submitting a contact form, does the page show a clear result? Does the selected language actually change the text?

Browser tests are useful for these paths because they exercise the page as a visitor sees it. The test can check accessible names and links rather than relying only on internal implementation details.

```js
await page.goto("/projects.html");
await page.getByRole("link", { name: /project details/i }).first().click();
await expect(page.getByRole("link", { name: /back to projects/i })).toBeVisible();
```

## Keep test data predictable

Some parts of this portfolio use live services, such as GitHub's public commit API. Tests should not fail just because that service is slow or its latest commit changed. I intercept the request in browser tests and supply a small, known response. That makes the expected result repeatable.

For server behavior, Node's test runner and Supertest exercise the API directly. Those tests are a good fit for checking validation, response codes, rate limits, and stored results without opening a browser.

## Choose the smallest useful test

A focused test is easier to understand and faster to run. I use a unit test for a small helper, an API integration test for a route contract, and a browser test when the behavior crosses the page and its interactions.

The important part is matching the test to the risk. A link destination can be asserted directly; a full end-to-end run is more useful for language switching, navigation, or a form journey.

## Turn failures into feedback

When a test fails, I want the failure to say what a visitor would notice. An assertion like “the Back to Projects link is visible” tells me more than a generic check that the page loaded. Over time, that makes the suite a practical checklist for keeping the portfolio usable.

The site source and test examples are in the [portfolio repository](https://github.com/Kage4Kyatto/portfolio). I also keep a separate [testing project](https://github.com/Kage4Kyatto/testing) for practicing test workflows.

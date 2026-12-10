## Validate in the browser and on the server

Browser validation helps someone correct a missing or malformed field before submitting. It is not a security boundary: requests can be sent without using the page at all. The server therefore checks required fields, validates the email format, sanitizes text, and applies length limits before storing a message.

The contact form asks for a name, email address, subject, and message. Keeping the fields focused makes it easier to understand what is needed and easier to explain how the submission is used.

## Make retries safe

Network errors can make it unclear whether a submission arrived. The form sends an idempotency key with the request so a retry of the same submission can be recognized instead of creating a duplicate. The server also rejects a reused key when the payload is different.

```js
const response = await fetch("/api/contact", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Idempotency-Key": idempotencyKey
  },
  body: JSON.stringify(payload)
});
```

## Add limits and keep notifications separate

Rate limiting reduces repeated automated submissions. It does not replace validation, but it adds a separate control for bursts of requests.

After a valid message is stored, notification delivery is handled through a queue. When email notifications are configured, the worker can retry delivery without making the visitor wait for the email provider. If notifications are not configured, the message still has its stored record and the site reports delivery health separately.

## Make the result clear

A reliable form should tell the visitor whether the message was accepted or whether they need to try again. On the backend, integration tests check validation and stored submissions; browser tests can check the visible success and error states.

The live form is on the [contact page](/contact.html), and the implementation is available in the [portfolio repository](https://github.com/Kage4Kyatto/portfolio).

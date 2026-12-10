## Start by collecting less

A contact form should ask for the information needed to answer a message, not every detail that might someday be useful. A name, a reply address, a subject, and the message are often enough. Fewer fields make the form easier to complete and reduce the amount of personal information the site must handle.

Be equally clear about optional fields. If a detail is not needed to respond, do not quietly make it mandatory.

## Explain what happens after submit

Tell visitors why the form asks for each field, where the message goes, and how long it may be kept. A privacy notice should describe the real setup, including any external service that may receive data. If messages have no automatic expiry, say so plainly and establish a review or deletion process.

This portfolio's [privacy information](/privacy.html) describes the message fields, storage, retention, and how to request a correction or removal. That information belongs near the form as well as in a standalone policy, so people can make an informed choice before submitting.

## Treat browser checks as helpful, not protective

Browser-side validation can point out a missing field quickly, but a request can bypass the page. Validate required fields, formats, and length limits again on the server before storing anything. Sanitize values for the places they will later be displayed, and return a clear error when a submission cannot be accepted.

Add separate safeguards for repeated requests. Rate limits can reduce bursts of automated submissions; idempotency keys can prevent an accidental retry from creating duplicate messages. Neither replaces validation, and both should fail in a way the visitor can understand.

## Keep notifications separate from storage

Sending an email alert is a different task from accepting and storing a message. Keeping notifications in a queue lets delivery retry without asking the visitor to submit the form again. If an email provider is used, disclose that conditional data sharing and do not send more than is necessary.

Finally, confirm whether the message was received without promising that someone has already read it. A simple success state, a useful failure state, and a working [contact form](/contact.html) complete a more trustworthy flow.

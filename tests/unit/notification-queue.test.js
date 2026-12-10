// Updated 2026-07-07
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const testDataDir = path.join(os.tmpdir(), `portfolio-notification-tests-${process.pid}`);
const deadLetterPath = path.join(testDataDir, "dead-letter.json");
process.env.PORTFOLIO_DATA_DIR = testDataDir;
process.env.NOTIFICATION_DEAD_LETTER_PATH = deadLetterPath;
process.env.NOTIFY_RETRY_DELAY_MS = "60000";
process.env.NOTIFY_MAX_ATTEMPTS = "3";

const {
  clearNotificationQueue,
  enqueueNotification,
  processQueueNow
} = require("../../backend/node/services/notificationQueue");
const { getNotificationQueue } = require("../../backend/node/data/storage");

const originalFetch = global.fetch;
const notification = {
  name: "Test Visitor",
  email: "visitor@example.com",
  subject: "Queue test",
  message: "A mocked notification."
};

test.beforeEach(async () => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
  fs.mkdirSync(testDataDir, { recursive: true });
  await clearNotificationQueue();
  delete process.env.RESEND_API_KEY;
  delete process.env.CONTACT_NOTIFY_TO;
  delete process.env.CONTACT_NOTIFY_FROM;
});

test.after(() => {
  global.fetch = originalFetch;
  fs.rmSync(testDataDir, { recursive: true, force: true });
});

test("notification queue delivers successfully through the mocked provider", async () => {
  process.env.RESEND_API_KEY = "test-api-key";
  process.env.CONTACT_NOTIFY_TO = "owner@example.com";
  let requestBody;
  global.fetch = async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    requestBody = JSON.parse(options.body);
    return { ok: true };
  };

  await enqueueNotification(notification);
  const snapshot = await processQueueNow();

  assert.equal(snapshot.queueDepth, 0);
  assert.equal(requestBody.to[0], "owner@example.com");
  assert.equal(requestBody.reply_to, notification.email);
  assert.equal(snapshot.totalProcessed, 1);
});

test("notification queue retains transient failures for retry", async () => {
  process.env.RESEND_API_KEY = "test-api-key";
  process.env.CONTACT_NOTIFY_TO = "owner@example.com";
  global.fetch = async () => ({
    ok: false,
    status: 503,
    text: async () => "provider unavailable"
  });

  await enqueueNotification(notification);
  const snapshot = await processQueueNow();
  const [queuedJob] = await getNotificationQueue();

  assert.equal(snapshot.queueDepth, 1);
  assert.equal(queuedJob.attempts, 1);
  assert.ok(queuedJob.nextAttemptAt > Date.now());
});

test("notification queue dead-letters jobs after the final failed attempt", async () => {
  process.env.RESEND_API_KEY = "test-api-key";
  process.env.CONTACT_NOTIFY_TO = "owner@example.com";
  global.fetch = async () => ({
    ok: false,
    status: 503,
    text: async () => "provider unavailable"
  });

  const queuePath = path.join(testDataDir, "notification_queue.json");
  fs.writeFileSync(queuePath, JSON.stringify([{
    id: 1,
    payload: notification,
    attempts: 2,
    nextAttemptAt: Date.now()
  }]));

  const snapshot = await processQueueNow();
  const deadLetters = JSON.parse(fs.readFileSync(deadLetterPath, "utf8"));

  assert.equal(snapshot.queueDepth, 0);
  assert.equal(deadLetters.length, 1);
  assert.equal(deadLetters[0].attempts, 3);
  assert.match(deadLetters[0].reason, /HTTP 503/);
});

test("notification queue dead-letters jobs when delivery is not configured", async () => {
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    return { ok: true };
  };

  await enqueueNotification(notification);
  const snapshot = await processQueueNow();
  const deadLetters = JSON.parse(fs.readFileSync(deadLetterPath, "utf8"));

  assert.equal(snapshot.queueDepth, 0);
  assert.equal(fetchCalled, false);
  assert.match(deadLetters[0].reason, /not configured/);
});

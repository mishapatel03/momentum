/**
 * Momentum: Gmail job alerts → inbox
 *
 * Runs inside YOUR Google account (script.google.com). Every hour it finds recent job-alert
 * emails from LinkedIn, Indeed, Naukri and Wellfound and sends them to your Momentum app,
 * which adds the jobs to your inbox. Already-imported emails and already-saved jobs are skipped.
 *
 * Setup (once):
 *   1. script.google.com → New project → paste this file.
 *   2. Project Settings (⚙) → Script properties → add:
 *        MOMENTUM_URL   = https://<your-app>.vercel.app
 *        INGEST_SECRET  = <the same value as INGEST_SECRET in Vercel>
 *   3. Select `setUpHourlyTrigger` → Run → allow the Gmail permissions.
 *   4. Select `importJobAlerts` → Run once to import right away.
 *
 * The secret lives in Script properties, never in this code.
 */

/** Gmail search: alert senders only, recent mail only. `{a b}` means "a OR b". */
const QUERY =
  "newer_than:3d {from:jobalerts-noreply@linkedin.com from:jobs-noreply@linkedin.com " +
  "from:alert@indeed.com from:donotreply@jobalert.indeed.com from:naukri.com from:wellfound.com}";
const BATCH_SIZE = 5; // keeps each request well under the server's size limit
const MAX_THREADS = 30;

function importJobAlerts() {
  const props = PropertiesService.getScriptProperties();
  const baseUrl = props.getProperty("MOMENTUM_URL");
  const secret = props.getProperty("INGEST_SECRET");
  if (!baseUrl || !secret) {
    throw new Error("Set MOMENTUM_URL and INGEST_SECRET in Project Settings → Script properties.");
  }

  const messages = [];
  for (const thread of GmailApp.search(QUERY, 0, MAX_THREADS)) {
    for (const message of thread.getMessages()) {
      messages.push({ id: message.getId(), html: message.getBody() });
    }
  }

  let added = 0;
  // Always send at least one (possibly empty) batch, so the app knows the script is alive.
  for (let i = 0; i === 0 || i < messages.length; i += BATCH_SIZE) {
    const response = UrlFetchApp.fetch(baseUrl.replace(/\/$/, "") + "/api/ingest/email", {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + secret },
      payload: JSON.stringify({ messages: messages.slice(i, i + BATCH_SIZE) }),
      muteHttpExceptions: true,
    });
    if (response.getResponseCode() !== 200) {
      throw new Error(
        "Momentum answered " + response.getResponseCode() + ": " + response.getContentText(),
      );
    }
    added += JSON.parse(response.getContentText()).jobsAdded;
  }
  console.log("Checked " + messages.length + " alert emails, added " + added + " new jobs.");
}

/** Run once: checks for job alerts every hour. Safe to run again (replaces the old trigger). */
function setUpHourlyTrigger() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === "importJobAlerts") ScriptApp.deleteTrigger(trigger);
  }
  ScriptApp.newTrigger("importJobAlerts").timeBased().everyHours(1).create();
  console.log("Hourly import is on.");
}

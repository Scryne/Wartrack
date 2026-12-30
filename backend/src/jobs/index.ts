import cron from "node-cron";
import type { Server as SocketIOServer } from "socket.io";
import { runSummarizeJob } from "./summarize.job";
import { clearInvalidSummaries } from "../services/summarize.service";
import { runIngestCycle } from "../services/ingest.service";
import { getNumberSetting } from "../services/settings.service";
import { jobMetrics, recordJobFailure } from "../lib/jobMetrics";
import { createBackup } from "../services/backup.service";

const lastRunAt: Record<"rss" | "ai", number> = { rss: 0, ai: 0 };
let aiJobRunning = false;

/** Cron ticks drift by a few hundred milliseconds; an interval must not lose a tick to that. */
const TICK_TOLERANCE_MS = 5_000;

/**
 * Whether `minutes` have passed since the last run.
 *
 * Elapsed time, not "minute of the hour divisible by N": with that rule a
 * 45-minute interval ran at :00 and :45, that is every 45 and then 15 minutes.
 */
export function isDue(lastRun: number, minutes: number, now: number): boolean {
  return now - lastRun >= minutes * 60_000 - TICK_TOLERANCE_MS;
}

/**
 * clearInvalidSummaries re-validates up to N rows synchronously, blocking the
 * event loop (and therefore every socket) for the duration. It used to run on
 * every AI tick; hourly is sufficient for a repair pass.
 */
const SUMMARY_REVALIDATE_INTERVAL_MS = 60 * 60_000;
let lastSummaryRevalidateAt = 0;

/**
 * Never two at once. A summarize run enqueues 20 articles behind a
 * 10-per-minute limiter, so it takes >= 2 minutes; without this the 1-minute
 * cron stacks overlapping runs that select the same unsummarized rows.
 */
async function runAiCycle(io: SocketIOServer): Promise<void> {
  if (aiJobRunning) return;
  aiJobRunning = true;

  try {
    const now = Date.now();
    if (now - lastSummaryRevalidateAt >= SUMMARY_REVALIDATE_INTERVAL_MS) {
      lastSummaryRevalidateAt = now;
      clearInvalidSummaries(300);
    }

    await runSummarizeJob(io);
  } finally {
    aiJobRunning = false;
  }
}

/**
 * Wrap a cron callback so a failure is logged and counted.
 *
 * node-cron v3 detects a returned Promise and attaches its own .catch(), which
 * emits a 'task-failed' event on an internal Task object that callers have no
 * handle on. Nothing subscribes to it, so a throwing tick is swallowed in
 * complete silence — verified by observing a task throw on three consecutive
 * ticks with no output and no process effect.
 *
 * The process surviving is correct. Losing the error is not: a cycle, or the
 * getNumberSetting() database read that decides whether to run at all, could
 * fail on every tick and stop ingestion permanently with no diagnostic. The
 * cycles therefore do not catch their own errors; this is where they are
 * counted.
 */
export function scheduledTask(name: string, task: () => Promise<void>): () => Promise<void> {
  return async () => {
    jobMetrics.job_run_total += 1;
    try {
      await task();
    } catch (err) {
      recordJobFailure(name);
      console.error(`[JOBS] ${name} tick failed:`, err);
    }
  };
}

export function registerJobs(io: SocketIOServer): void {
  /* ── Heartbeat (30 dk) ── */
  cron.schedule("*/30 * * * *", () => {
    io.emit("jobs:heartbeat", {
      timestamp: new Date().toISOString()
    });
  });

  // Escape hatch for automated environments. Booting normally fans out to
  // every configured feed, which in CI means fifteen outbound requests to real
  // news sites — slow, flaky, and not something a smoke test should be doing
  // to third parties.
  //
  // This suppresses the scheduled cycles as well as the initial one. Skipping
  // only the initial fetch would still leave the RSS cron free to fire mid-run
  // whenever the wall clock happened to land on its interval.
  if (process.env.DISABLE_SCHEDULED_FETCH === "1") {
    console.info("[JOBS] DISABLE_SCHEDULED_FETCH=1 — RSS ve AI görevleri devre dışı.");
    return;
  }

  /* ── RSS Feed + Event Extraction (gercek zamanli) ── */
  cron.schedule(
    "*/10 * * * * *",
    scheduledTask("rss", async () => {
      const now = Date.now();
      if (!isDue(lastRunAt.rss, getNumberSetting("rss.interval", 5, 1, 60), now)) return;
      lastRunAt.rss = now;
      await runIngestCycle(io);
    })
  );

  /* ── AI Summarize (dinamik interval) ── */
  cron.schedule(
    "* * * * *",
    scheduledTask("ai", async () => {
      const now = Date.now();
      if (!isDue(lastRunAt.ai, getNumberSetting("ai.interval", 1, 1, 60), now)) return;
      lastRunAt.ai = now;
      await runAiCycle(io);
    })
  );

  /* ── Database Backup (Saatlik: RPO <= 1 saat) ── */
  cron.schedule(
    "0 * * * *",
    scheduledTask("backup", async () => {
      const result = await createBackup();
      console.info(`[BACKUP] Otomatik veritabanı yedeği alındı: ${result.filename} (${(result.sizeBytes / 1024).toFixed(1)} KB)`);
    })
  );

  /* ── İlk çalışma: backend başlar başlamaz ── */
  // scheduledTask() rather than a bare try/catch: setImmediate does not adopt
  // the returned promise, so an unguarded rejection here would reach
  // index.ts's unhandledRejection handler and exit the process at boot.
  void scheduledTask("rss:initial", async () => {
    console.info("[RSS] İlk tarama başlatılıyor…");
    lastRunAt.rss = Date.now();
    await runIngestCycle(io);

    // AI özetleme 30 saniye sonra başlasın (RSS'in bitmesini bekle)
    setTimeout(() => {
      void scheduledTask("ai:initial", () => runAiCycle(io))();
    }, 30_000);
  })();
}

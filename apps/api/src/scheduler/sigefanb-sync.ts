import {
  isValidHoraHHmm,
  type SigefanbSyncScheduleConfig,
} from "../institucion/defaults";
import { getSigefanbSyncSchedule } from "../institucion/service";
import {
  getLocalHourMinuteInTimeZone,
  resolveSafeTimeZone,
} from "../institucion/timezone";
import { sincronizarTodosDesdeSigefanb } from "../sigefanb/sync-all";
import { withJobLease } from "./leader-lock";

export const SIGEFANB_SYNC_LEASE = "sigefanb-nightly-sync";
const SIGEFANB_SYNC_WINDOW_MINUTES = 15;

let lastCompletedDateKey: string | null = null;

export function resetSigefanbSyncStateForTests(): void {
  lastCompletedDateKey = null;
}

export function shouldRunSigefanbSyncNow(
  now: Date,
  schedule: SigefanbSyncScheduleConfig,
  alreadyRanDateKey: string | null = lastCompletedDateKey,
): { shouldRun: boolean; dateKey: string; timeZone: string } {
  const timeZone = resolveSafeTimeZone(schedule.zonaHoraria);
  const { hour, minute, dateKey } = getLocalHourMinuteInTimeZone(now, timeZone);

  if (!schedule.activo || !isValidHoraHHmm(schedule.hora)) {
    return { shouldRun: false, dateKey, timeZone };
  }

  if (alreadyRanDateKey === dateKey) {
    return { shouldRun: false, dateKey, timeZone };
  }

  const [targetHStr, targetMStr] = schedule.hora.split(":");
  const targetH = Number.parseInt(targetHStr ?? "0", 10);
  const targetM = Number.parseInt(targetMStr ?? "0", 10);
  const nowMinutes = hour * 60 + minute;
  const targetMinutes = targetH * 60 + targetM;

  const shouldRun =
    nowMinutes >= targetMinutes &&
    nowMinutes < targetMinutes + SIGEFANB_SYNC_WINDOW_MINUTES;

  return { shouldRun, dateKey, timeZone };
}

export async function runSigefanbNightlySync(): Promise<{ degraded: boolean }> {
  return withJobLease(
    SIGEFANB_SYNC_LEASE,
    async () => {
      const result = await sincronizarTodosDesdeSigefanb();
      return { degraded: result.degraded };
    },
    () => ({ degraded: false }),
  );
}

export async function checkScheduledSigefanbSync(
  now: Date = new Date(),
  deps?: {
    getSchedule?: () => Promise<SigefanbSyncScheduleConfig>;
    runSync?: () => Promise<{ degraded: boolean }>;
  },
): Promise<{ degraded: boolean; ran: boolean }> {
  const schedule = await (deps?.getSchedule ?? getSigefanbSyncSchedule)();
  const check = shouldRunSigefanbSyncNow(now, schedule, lastCompletedDateKey);
  if (!check.shouldRun) {
    return { degraded: false, ran: false };
  }

  lastCompletedDateKey = check.dateKey;
  const result = await (deps?.runSync ?? runSigefanbNightlySync)();
  return { degraded: result.degraded, ran: true };
}

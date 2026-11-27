import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  checkScheduledSigefanbSync,
  resetSigefanbSyncStateForTests,
  shouldRunSigefanbSyncNow,
} from "./sigefanb-sync";

describe("scheduler/sigefanb-sync", () => {
  afterEach(() => {
    resetSigefanbSyncStateForTests();
  });

  it("evalúa ventana horaria según activo, hora y zona horaria IANA", () => {
    // 06:35 UTC = 02:35 en UTC-4 (Etc/GMT+4)
    const now = new Date("2026-11-26T06:35:00.000Z");
    expect(
      shouldRunSigefanbSyncNow(
        now,
        { activo: true, hora: "02:30", zonaHoraria: "Etc/GMT+4" },
        null,
      ),
    ).toEqual({
      shouldRun: true,
      dateKey: "2026-11-26",
      timeZone: "Etc/GMT+4",
    });

    // Fuera de la ventana (02:10 local < 02:30)
    expect(
      shouldRunSigefanbSyncNow(
        new Date("2026-11-26T06:10:00.000Z"),
        { activo: true, hora: "02:30", zonaHoraria: "Etc/GMT+4" },
        null,
      ).shouldRun,
    ).toBe(false);

    // Ya ejecutado el mismo día
    expect(
      shouldRunSigefanbSyncNow(
        now,
        { activo: true, hora: "02:30", zonaHoraria: "Etc/GMT+4" },
        "2026-11-26",
      ).shouldRun,
    ).toBe(false);

    // Desactivado
    expect(
      shouldRunSigefanbSyncNow(
        now,
        { activo: false, hora: "02:30", zonaHoraria: "Etc/GMT+4" },
        null,
      ).shouldRun,
    ).toBe(false);
  });

  it("ejecuta la sincronización una sola vez por día dentro de la ventana configurada", async () => {
    const runSync = vi.fn().mockResolvedValue({ degraded: false });
    const getSchedule = vi.fn().mockResolvedValue({
      activo: true,
      hora: "03:00",
      zonaHoraria: "UTC",
    });

    // Antes de la hora: no corre
    const early = await checkScheduledSigefanbSync(
      new Date("2026-11-26T02:59:00.000Z"),
      { getSchedule, runSync },
    );
    expect(early).toEqual({ degraded: false, ran: false });
    expect(runSync).not.toHaveBeenCalled();

    // Dentro de ventana: corre una vez
    const onTime = await checkScheduledSigefanbSync(
      new Date("2026-11-26T03:02:00.000Z"),
      { getSchedule, runSync },
    );
    expect(onTime).toEqual({ degraded: false, ran: true });
    expect(runSync).toHaveBeenCalledTimes(1);

    // Siguiente tick el mismo día: no repite
    const secondTick = await checkScheduledSigefanbSync(
      new Date("2026-11-26T03:05:00.000Z"),
      { getSchedule, runSync },
    );
    expect(secondTick).toEqual({ degraded: false, ran: false });
    expect(runSync).toHaveBeenCalledTimes(1);

    // Día siguiente dentro de ventana: vuelve a correr
    const nextDay = await checkScheduledSigefanbSync(
      new Date("2026-11-27T03:00:00.000Z"),
      { getSchedule, runSync },
    );
    expect(nextDay).toEqual({ degraded: false, ran: true });
    expect(runSync).toHaveBeenCalledTimes(2);
  });
});

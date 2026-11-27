import { describe, expect, it } from "vite-plus/test";
import {
  collectKnownCedulas,
  maskAuditMetadataRecord,
  maskKnownCedulasInString,
} from "./migrar-correos-opacos-helpers";

describe("migrar-correos-opacos-helpers", () => {
  const known = collectKnownCedulas([
    { cedula: "12345678", nacionalidad: "V" },
    { cedula: "9876543", nacionalidad: "E" },
  ]);
  const domains = ["agenda.mppd.local"];

  it("masks legacy internal emails and known cedulas while preserving unrelated numbers and opaque emails", () => {
    const input =
      "Alta v12345678@agenda.mppd.local (V-12.345.678), e9876543.ab12cd34@agenda.mppd.local, otro 9876543; id 999888777 intacto y u-cm9opaque@agenda.mppd.local intacto";
    const result = maskKnownCedulasInString(input, known, domains);

    expect(result).toBe(
      "Alta V-••••5678 (V-••••5678), E-••••6543, otro E-••••6543; id 999888777 intacto y u-cm9opaque@agenda.mppd.local intacto",
    );
    expect(result).not.toContain("12345678");
    expect(result).not.toContain("9876543");
  });

  it("is idempotent across repeated metadata passes", () => {
    const metadata = {
      name: "Oficial",
      cedula: "12345678",
      changes: {
        email: {
          from: "v12345678@agenda.mppd.local",
          to: "oficial@mppd.gob.ve",
        },
      },
      note: "Consultó E-9876543 en foto /api/sigefanb/foto/9876543",
      timestamp: 1764160000,
    };

    const first = maskAuditMetadataRecord(metadata, known, domains);
    expect(first.changed).toBe(true);
    expect(first.value).toEqual({
      name: "Oficial",
      cedula: "V-••••5678",
      changes: {
        email: {
          from: "V-••••5678",
          to: "oficial@mppd.gob.ve",
        },
      },
      note: "Consultó E-••••6543 en foto /api/sigefanb/foto/[redacted]",
      timestamp: 1764160000,
    });

    const second = maskAuditMetadataRecord(first.value, known, domains);
    expect(second.changed).toBe(false);
    expect(second.value).toEqual(first.value);
  });
});

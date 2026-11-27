import { describe, expect, it } from "vite-plus/test";
import {
  buildOpaqueFotoEtag,
  buildOpaqueFotoUrl,
  buildPersonaFotoUrl,
  buildTokenFotoUrl,
  buildUserFotoUrl,
  maskEmailForAudit,
  maskQueryForAudit,
  signFotoToken,
  verifyFotoToken,
} from "./foto-token";

const TEST_SECRET = "test-auth-secret-with-at-least-32-characters";

describe("sigefanb foto-token", () => {
  it("signs and verifies an opaque token without exposing cedula in plaintext", () => {
    const nowMs = Date.UTC(2026, 10, 26, 14, 0, 0);
    const token = signFotoToken("V-12.345.678", {
      secret: TEST_SECRET,
      nowMs,
      ttlSeconds: 86400,
    });

    expect(token).not.toContain("12345678");
    const decodedAscii = Buffer.from(token, "base64url").toString("utf8");
    expect(decodedAscii).not.toContain("12345678");

    const verified = verifyFotoToken(token, {
      secret: TEST_SECRET,
      nowMs: nowMs + 60_000,
    });
    expect(verified).not.toBeNull();
    expect(verified?.cedula).toBe("12345678");
  });

  it("rejects tampered, malformed, wrong-secret, and expired tokens", () => {
    const nowMs = Date.UTC(2026, 10, 26, 14, 0, 0);
    const token = signFotoToken("15987654", {
      secret: TEST_SECRET,
      nowMs,
      ttlSeconds: 60,
    });

    // Tampered character
    const lastChar = token.slice(-1);
    const tampered = `${token.slice(0, -1)}${lastChar === "a" ? "b" : "a"}`;
    expect(
      verifyFotoToken(tampered, { secret: TEST_SECRET, nowMs }),
    ).toBeNull();

    // Wrong secret
    expect(
      verifyFotoToken(token, {
        secret: "another-secret-with-more-than-32-characters",
        nowMs,
      }),
    ).toBeNull();

    // Expired
    expect(
      verifyFotoToken(token, {
        secret: TEST_SECRET,
        nowMs: nowMs + 120_000,
      }),
    ).toBeNull();

    // Malformed
    expect(
      verifyFotoToken("not-valid-token!!!", { secret: TEST_SECRET }),
    ).toBeNull();
  });

  it("builds opaque foto URLs with priority userId > personaId > token > fallback", () => {
    process.env.AUTH_SECRET = TEST_SECRET;

    expect(
      buildOpaqueFotoUrl({
        userId: "user-1",
        personaId: "persona-1",
        cedula: "12345678",
        fallbackImage: "/fallback.png",
      }),
    ).toBe(buildUserFotoUrl("user-1"));

    expect(
      buildOpaqueFotoUrl({
        userId: null,
        personaId: "persona-1",
        cedula: "12345678",
        fallbackImage: "/fallback.png",
      }),
    ).toBe(buildPersonaFotoUrl("persona-1"));

    const tokenUrl = buildOpaqueFotoUrl({
      userId: null,
      personaId: null,
      cedula: "12345678",
      fallbackImage: "/fallback.png",
    });
    expect(tokenUrl).toMatch(/^\/api\/sigefanb\/foto\/t\/[A-Za-z0-9_-]+$/);
    expect(tokenUrl).not.toContain("12345678");
    expect(buildTokenFotoUrl("12345678")).toBe(tokenUrl);

    expect(
      buildOpaqueFotoUrl({
        userId: "user-1",
        personaId: null,
        cedula: null,
        fallbackImage: "/avatar/1.png",
      }),
    ).toBe("/avatar/1.png");
  });

  it("builds opaque ETag without cedula", () => {
    const etag = buildOpaqueFotoEtag("12345678", 20480, TEST_SECRET);
    expect(etag).toMatch(/^"sigefanb-[a-f0-9]{24}"$/);
    expect(etag).not.toContain("12345678");
  });

  it("masks cedulas in audit queries and synthetic emails", () => {
    expect(maskQueryForAudit("V-12.345.678")).toBe("V-••••5678");
    expect(maskQueryForAudit("buscar 15234567")).toBe("buscar ••••4567");
    expect(maskQueryForAudit("Coronel Pérez")).toBe("Coronel Pérez");
    expect(
      maskEmailForAudit("v12345678@agenda.mppd.local", "12345678", "V"),
    ).toBe("V-••••5678");
    expect(maskEmailForAudit("coronel@mppd.gob.ve")).toBe(
      "coronel@mppd.gob.ve",
    );
  });
});

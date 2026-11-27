import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { clearFailedFotoUrlsCache } from "@/hooks/use-responsable-foto";
import {
  PERSONA_FOTO_DEFAULT_POSITION,
  PERSONA_FOTO_POSITION_TOKEN,
  PERSONA_FOTO_SIZE_CLASSES,
  PersonaFoto,
  type PersonaFotoSize,
} from "./persona-foto";

vi.mock("@/lib/resolve-avatar-src", () => ({
  resolveAvatarSrc: (src: string | undefined) =>
    src?.startsWith("/api/") ? `https://api.example.com${src}` : src,
}));

describe("PersonaFoto", () => {
  afterEach(() => {
    cleanup();
    clearFailedFotoUrlsCache();
  });

  it("exposes the single framing token defaults", () => {
    expect(PERSONA_FOTO_POSITION_TOKEN).toBe("--persona-foto-position");
    expect(PERSONA_FOTO_DEFAULT_POSITION).toBe("50% 18%");
  });

  it("renders all square size variants without rounded-full", () => {
    const sizes: PersonaFotoSize[] = ["xs", "sm", "md", "lg", "xl", "ficha"];
    for (const size of sizes) {
      const { container, unmount } = render(
        <PersonaFoto name="Carlos Díaz" size={size} formato="cuadrado" />,
      );
      const root = container.querySelector('[data-slot="persona-foto"]');
      expect(root).not.toBeNull();
      expect(root).toHaveAttribute("data-size", size);
      expect(root).toHaveAttribute("data-formato", "cuadrado");
      expect(root?.className).not.toContain("rounded-full");
      for (const token of PERSONA_FOTO_SIZE_CLASSES.cuadrado[size].split(" ")) {
        expect(root?.className).toContain(token);
      }
      unmount();
    }
  });

  it("defaults ficha to 3:4 portrait format and supports portrait explicitly", () => {
    const { container } = render(
      <PersonaFoto
        name="G/B Carlos Díaz"
        fotoUrl="/api/sigefanb/foto/u/u-ficha"
        size="ficha"
      />,
    );
    const root = container.querySelector('[data-slot="persona-foto"]');
    expect(root).toHaveAttribute("data-formato", "retrato");
    expect(root?.className).toContain("aspect-[3/4]");
    expect(root?.className).not.toContain("rounded-full");

    const img = screen.getByRole("img", { name: "G/B Carlos Díaz" });
    expect(img).toHaveAttribute(
      "src",
      "https://api.example.com/api/sigefanb/foto/u/u-ficha",
    );
    expect(img).toHaveAttribute("loading", "eager");
    expect(img.className).toContain("object-persona");
    expect(img.className).toContain("rounded-[inherit]");
    expect(img.className).not.toContain("rounded-full");
  });

  it("falls back from failed fotoUrl to local image and then to initials in the same frame", () => {
    const { container } = render(
      <PersonaFoto
        userId="u-fallback-1"
        name="Cnel. Ana Bolívar"
        fotoUrl="/api/sigefanb/foto/u/u-fallback-1"
        image="/api/user/avatar/local-1"
        size="md"
      />,
    );

    const primaryImg = screen.getByRole("img", { name: "Cnel. Ana Bolívar" });
    expect(primaryImg).toHaveAttribute(
      "src",
      "https://api.example.com/api/sigefanb/foto/u/u-fallback-1",
    );

    fireEvent.error(primaryImg);

    const secondaryImg = screen.getByRole("img", {
      name: "Cnel. Ana Bolívar",
    });
    expect(secondaryImg).toHaveAttribute(
      "src",
      "https://api.example.com/api/user/avatar/local-1",
    );

    fireEvent.error(secondaryImg);

    expect(screen.queryByRole("img")).toBeNull();
    const fallback = container.querySelector(
      '[data-slot="persona-foto-fallback"]',
    );
    expect(fallback?.textContent).toBe("AB");
    expect(fallback?.className).toContain("rounded-[inherit]");
    expect(fallback?.className).not.toContain("rounded-full");
  });

  it("treats onLoad with naturalWidth === 0 as failed and updates sibling photos", () => {
    const { container } = render(
      <div>
        <PersonaFoto
          personaId="p-broken-1"
          name="Sila Becerra"
          fotoUrl="/api/sigefanb/foto/p/p-broken-1"
        />
        <PersonaFoto
          personaId="p-broken-1"
          name="Sila Becerra"
          fotoUrl="/api/sigefanb/foto/p/p-broken-1"
        />
      </div>,
    );

    const imgs = screen.getAllByRole("img", { name: "Sila Becerra" });
    expect(imgs).toHaveLength(2);
    Object.defineProperty(imgs[0], "naturalWidth", {
      configurable: true,
      value: 0,
    });
    fireEvent.load(imgs[0]);

    expect(screen.queryAllByRole("img")).toHaveLength(0);
    const fallbacks = container.querySelectorAll(
      '[data-slot="persona-foto-fallback"]',
    );
    expect(fallbacks).toHaveLength(2);
    expect(fallbacks[0]?.textContent).toBe("SB");
  });
});

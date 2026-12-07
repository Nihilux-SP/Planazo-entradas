import { describe, expect, it, vi } from "vitest";
import {
  appSource,
  indexHtml,
  loadApp,
  sampleEvents,
  sampleUser,
} from "./helpers.js";

const session = {
  token: "token-1",
  refreshToken: "refresh-1",
  user: sampleUser,
};

function submit(selector) {
  document.querySelector(selector).dispatchEvent(
    new Event("submit", { bubbles: true, cancelable: true }),
  );
}

const waitFor = (callback, options) =>
  vi.waitFor(callback, { timeout: 5000, ...options });

describe("Planazo frontend", () => {
  it("carga el catálogo, las estadísticas y escapa el HTML de los eventos", async () => {
    const events = [
      ...sampleEvents.slice(0, 2),
      { ...sampleEvents[2], title: '<img src=x onerror="window.__xss=1">' },
    ];
    const { api } = await loadApp({ events });

    await waitFor(() => {
      expect(document.querySelector("#stat-events").textContent).toBe("3");
    });

    expect(document.querySelectorAll("#event-grid .event-card")).toHaveLength(3);
    expect(document.querySelector("#stat-cities").textContent).toBe("2");
    expect(document.querySelector("#result-count").textContent).toBe("3 planes");
    expect(document.querySelector("#event-grid").innerHTML).toContain("&lt;img");
    expect(document.querySelector("#event-grid").innerHTML).not.toContain('<img src=x');
    expect(window.__xss).toBeUndefined();
    expect(api).toHaveBeenCalledWith(expect.stringContaining("/api/events?"), expect.any(Object));
  });

  it("filtra por tipo y actualiza el contador de resultados", async () => {
    const { api } = await loadApp();

    const type = document.querySelector("#type");
    type.value = "Cine";
    type.dispatchEvent(new Event("change", { bubbles: true }));

    await waitFor(() => {
      expect(document.querySelector("#result-count").textContent).toBe("1 plan");
    });

    const cards = document.querySelectorAll("#event-grid .event-card");
    expect(cards).toHaveLength(1);
    expect(cards[0].textContent).toContain("Estrenos de otoño");
    expect(document.querySelector("#active-filters").textContent).toContain("Cine");

    const lastRequest = api.mock.calls.at(-1)[0];
    expect(lastRequest).toContain("type=Cine");
    expect(lastRequest).toContain("city=Todas");
  });

  it("sincroniza los favoritos con el backend al pulsar el corazón", async () => {
    const { api } = await loadApp({ session });

    await waitFor(() => {
      expect(document.querySelector("#favorites-count").textContent).toBe("0 guardados");
    });

    document.querySelector('[data-fav="1"]').click();

    await waitFor(() => {
      expect(document.querySelector('[data-fav="1"]').classList.contains("active")).toBe(true);
    });
    expect(document.querySelector("#fav-count").textContent).toBe("1");
    expect(api).toHaveBeenCalledWith("/api/favorites/1", expect.objectContaining({ method: "POST" }));

    document.querySelector('[data-fav="1"]').click();

    await waitFor(() => {
      expect(document.querySelector('[data-fav="1"]').classList.contains("active")).toBe(false);
    });
    expect(document.querySelector("#fav-count").textContent).toBe("0");
    expect(api).toHaveBeenCalledWith("/api/favorites/1", expect.objectContaining({ method: "DELETE" }));
  });

  it("calcula el total de la reserva y envía la cantidad elegida", async () => {
    const { api } = await loadApp({ session });

    document.querySelector('[data-book="1"]').click();

    expect(document.querySelector("#booking-dialog").hasAttribute("open")).toBe(true);
    expect(document.querySelector("#booking-title").textContent).toBe("Noche de rock");
    expect(document.querySelector("#booking-unit").textContent).toBe("20€");
    expect(document.querySelector("#booking-total").textContent).toBe("40€");

    const quantity = document.querySelector("#booking-quantity");
    quantity.value = "3";
    quantity.dispatchEvent(new Event("change", { bubbles: true }));

    expect(document.querySelector("#booking-total").textContent).toBe("60€");

    submit("#booking-form");

    await waitFor(() => {
      expect(api).toHaveBeenCalledWith("/api/bookings", expect.objectContaining({ method: "POST" }));
    });

    const request = api.mock.calls.find(
      ([url, init]) => url === "/api/bookings" && init.method === "POST",
    );
    expect(JSON.parse(request[1].body)).toEqual({ eventId: 1, quantity: 3 });
  });

  it("guarda los tokens al iniciar sesión y pinta el usuario", async () => {
    const { api } = await loadApp();

    document.querySelector("#open-auth").click();
    document.querySelector('#auth-form input[name="email"]').value = "cliente@planazo.local";
    document.querySelector('#auth-form input[name="password"]').value = "ClaveSegura2026";
    submit("#auth-form");

    await waitFor(() => {
      expect(localStorage.getItem("planazo_token")).toBe("token-1");
    });

    expect(localStorage.getItem("planazo_refresh_token")).toBe("refresh-1");
    expect(document.querySelector("#session-area").textContent).toContain("cliente@planazo.local");
    expect(api).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({ method: "POST" }));

    const loginRequest = api.mock.calls.find(
      ([url, init]) => url === "/api/auth/login" && init.method === "POST",
    );
    expect(JSON.parse(loginRequest[1].body)).toEqual({
      email: "cliente@planazo.local",
      password: "ClaveSegura2026",
    });

    // El diálogo se cierra con un setTimeout de 700 ms; esperamos para no dejar timers vivos.
    await waitFor(
      () => {
        expect(document.querySelector("#auth-dialog").hasAttribute("open")).toBe(false);
      },
      { timeout: 5000 },
    );
  });

  it("no referencia IDs del DOM que no existan en index.html", () => {
    const referencedIds = new Set(
      [...appSource.matchAll(/\$\("#([A-Za-z0-9_-]+)"\)/g)].map((match) => match[1]),
    );
    const htmlIds = new Set(
      [...indexHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]),
    );
    // Estos IDs los crea app.js dinámicamente dentro de #session-area.
    const dynamicIds = new Set(["logout", "open-auth"]);

    const missing = [...referencedIds].filter(
      (id) => !htmlIds.has(id) && !dynamicIds.has(id),
    );
    expect(missing).toEqual([]);

    const allHtmlIds = [...indexHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(allHtmlIds.length).toBe(new Set(allHtmlIds).size);
  });
});

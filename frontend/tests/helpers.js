import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";

const testsDirectory = dirname(fileURLToPath(import.meta.url));
const frontendDirectory = resolve(testsDirectory, "..");

export const indexHtml = readFileSync(resolve(frontendDirectory, "index.html"), "utf8");
export const appSource = readFileSync(resolve(frontendDirectory, "app.js"), "utf8");

const headMarkup = indexHtml.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
const bodyMarkup = indexHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? "";

export const sampleUser = {
  id: 1,
  email: "cliente@planazo.local",
  role: "CLIENTE",
};

export const sampleEvents = [
  {
    id: 1,
    type: "Concierto",
    title: "Noche de rock",
    venue: "Sala A",
    city: "Madrid",
    date: "2026-11-07",
    time: "21:00",
    price: 20,
    image: "concert",
    accent: "#ffb86b",
    featured: true,
  },
  {
    id: 2,
    type: "Cine",
    title: "Estrenos de otoño",
    venue: "Cines B",
    city: "Madrid",
    date: "2026-11-18",
    time: "18:00",
    price: 9,
    image: "cinema",
    accent: "#7dd3fc",
    featured: false,
  },
  {
    id: 3,
    type: "Teatro",
    title: "Hamlet",
    venue: "Teatro C",
    city: "Valencia",
    date: "2026-11-24",
    time: "20:30",
    price: 22,
    image: "theatre",
    accent: "#d5b4ff",
    featured: true,
  },
];

export function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
  };
}

function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function filterEvents(events, url) {
  const params = new URL(url, "http://localhost").searchParams;
  const search = normalize(params.get("search") || "");
  const type = params.get("type") || "Todos";
  const city = params.get("city") || "Todas";
  const sort = params.get("sort") || "date";

  const result = events.filter((event) => {
    if (type !== "Todos" && event.type !== type) return false;
    if (city !== "Todas" && event.city !== city) return false;
    if (search && !normalize(`${event.title} ${event.venue} ${event.city}`).includes(search)) return false;
    return true;
  });

  return [...result].sort((left, right) => {
    if (sort === "price-asc") return left.price - right.price;
    if (sort === "price-desc") return right.price - left.price;
    if (sort === "title") return left.title.localeCompare(right.title, "es");
    return `${left.date}${left.time}`.localeCompare(`${right.date}${right.time}`);
  });
}

export function mockApi({
  events = sampleEvents,
  favorites = [],
  bookings = [],
  user = sampleUser,
  loginUser = sampleUser,
} = {}) {
  const favoritesState = new Set(favorites);
  const bookingsState = [...bookings];
  let nextBookingId = 100;

  return vi.fn(async (url, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    const path = new URL(url, "http://localhost").pathname;

    if (method === "GET" && path === "/api/stats") {
      return jsonResponse({
        events: events.length,
        cities: new Set(events.map((event) => event.city)).size,
        bookings: bookingsState.length,
        users: 3,
      });
    }
    if (method === "GET" && path === "/api/events/featured") {
      return jsonResponse({ data: events.filter((event) => event.featured) });
    }
    if (method === "GET" && path === "/api/events") {
      const data = filterEvents(events, url);
      return jsonResponse({ data, total: data.length });
    }
    if (method === "GET" && /^\/api\/events\/\d+$/.test(path)) {
      const id = Number(path.split("/").pop());
      return jsonResponse({ data: events.find((event) => event.id === id) });
    }
    if (method === "GET" && path === "/api/favorites") {
      return jsonResponse([...favoritesState]);
    }
    if (method === "POST" && /^\/api\/favorites\/\d+$/.test(path)) {
      const id = Number(path.split("/").pop());
      favoritesState.add(id);
      return jsonResponse({ eventId: id, message: "Añadido a tus favoritos" }, 201);
    }
    if (method === "DELETE" && /^\/api\/favorites\/\d+$/.test(path)) {
      favoritesState.delete(Number(path.split("/").pop()));
      return jsonResponse(undefined, 204);
    }
    if (method === "GET" && path === "/api/bookings/me") {
      return jsonResponse(bookingsState);
    }
    if (method === "POST" && path === "/api/bookings") {
      const payload = JSON.parse(init.body || "{}");
      const event = events.find((item) => item.id === payload.eventId);
      const booking = {
        id: nextBookingId++,
        eventId: payload.eventId,
        quantity: payload.quantity,
        title: event?.title || "",
        venue: event?.venue || "",
        city: event?.city || "",
        eventDate: event?.date || "",
        eventTime: event?.time || "",
        price: event?.price || 0,
      };
      bookingsState.unshift(booking);
      return jsonResponse({ data: booking, message: "Reserva confirmada" }, 201);
    }
    if (method === "POST" && path === "/api/auth/login") {
      return jsonResponse({ token: "token-1", refreshToken: "refresh-1", expiresIn: 900, user: loginUser });
    }
    if (method === "POST" && path === "/api/auth/register") {
      return jsonResponse({ token: "token-1", refreshToken: "refresh-1", expiresIn: 900, user: loginUser }, 201);
    }
    if (method === "GET" && path === "/api/auth/me") {
      return jsonResponse({ user });
    }
    if (method === "POST" && path === "/api/auth/refresh") {
      return jsonResponse({ token: "token-2", refreshToken: "refresh-2", expiresIn: 900, user });
    }
    if (method === "POST" && path === "/api/auth/logout") {
      return jsonResponse({ message: "Sesión cerrada" });
    }
    if (method === "GET" && path === "/api/auth/users") {
      return jsonResponse({
        data: [{ id: user.id, email: user.email, role: user.role, createdAt: "2026-01-01T00:00:00" }],
        total: 1,
      });
    }
    if (method === "PATCH" && /^\/api\/auth\/users\/\d+\/role$/.test(path)) {
      const role = new URL(url, "http://localhost").searchParams.get("role");
      return jsonResponse({ user: { ...user, role } });
    }

    throw new Error(`Petición no simulada: ${method} ${url}`);
  });
}

export function resetDocument() {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("data-theme");
  history.replaceState(null, "", "/");
  localStorage.clear();
}

export async function loadApp({ events, fetchImpl, session } = {}) {
  resetDocument();
  document.head.innerHTML = headMarkup;
  document.body.innerHTML = bodyMarkup;

  if (session) {
    localStorage.setItem("planazo_token", session.token);
    localStorage.setItem("planazo_refresh_token", session.refreshToken ?? "refresh-1");
    localStorage.setItem("planazo_user", JSON.stringify(session.user));
  }

  const api = fetchImpl ?? mockApi({ events });
  global.fetch = api;

  new Function(appSource)();

  await vi.waitFor(() => {
    const grid = document.querySelector("#event-grid");
    if (!grid || grid.innerHTML.includes("skeleton")) {
      throw new Error("El catálogo todavía se está cargando");
    }
  }, { timeout: 5000 });

  return { api, events: events ?? sampleEvents };
}

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listeners = vi.hoisted(() => new Map<string, (payload?: unknown) => void>());
vi.mock("../../lib/socket", () => ({
  socket: {
    connected: false,
    on: (name: string, fn: (payload?: unknown) => void) => listeners.set(name, fn),
    off: () => undefined,
    connect: vi.fn(),
    disconnect: vi.fn()
  }
}));

import CommandPalette, { filterCommands } from "../CommandPalette";
import ConfirmDialog from "../ConfirmDialog";
import ErrorBoundary from "../ErrorBoundary";
import SettingsDialog from "../SettingsDialog";
import { ToastContainer } from "../Toast";
import EventPanel from "../../panels/EventPanel";
import MediaPanel from "../../panels/MediaPanel";
import { useSocket } from "../../hooks/useSocket";
import { confirmAction } from "../../lib/confirm";
import { showToast, useToastStore } from "../../lib/toast";
import { useConnectionStore } from "../../stores/useConnectionStore";
import { useEventStore } from "../../stores/useEventStore";
import { useOverlayStore } from "../../stores/useOverlayStore";
import { useSettingsStore } from "../../stores/useSettingsStore";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(() => Promise.resolve(json({ data: [], clusters: [] })));
  vi.stubGlobal("fetch", fetchMock);
  useToastStore.setState({ toasts: [] });
  Element.prototype.scrollIntoView = vi.fn();
});

describe("live connection", () => {
  it("reads everything again after a drop, not on the first connect", async () => {
    useConnectionStore.setState({ connected: false, everConnected: false });
    const Probe = () => {
      useSocket();
      return null;
    };
    render(<Probe />);
    act(() => listeners.get("connect")?.());
    expect(fetchMock).not.toHaveBeenCalled();
    act(() => listeners.get("disconnect")?.());
    expect(useConnectionStore.getState().connected).toBe(false);
    act(() => listeners.get("connect")?.());
    await waitFor(() => expect(useToastStore.getState().toasts[0]?.message).toMatch(/Bağlantı geri geldi/));
    const paths = fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname);
    for (const path of ["/api/feed", "/api/pins", "/api/feed/map-pins", "/api/events", "/api/bookmarks"]) expect(paths).toContain(path);
  });
});

describe("command palette", () => {
  it("finds Turkish commands typed without Turkish letters", () => {
    expect(filterCommands("kizildeniz").map((c) => c.id)).toContain("ws-red-sea");
    expect(filterCommands("OZET").map((c) => c.id)).toContain("brief");
  });
  it("opens from inside a text field and runs the chosen command", async () => {
    render(
      <>
        <input aria-label="alan" />
        <CommandPalette />
      </>
    );
    fireEvent.keyDown(screen.getByLabelText("alan"), { key: "k", ctrlKey: true });
    const box = await screen.findByRole("combobox");
    fireEvent.change(box, { target: { value: "ayarlari ac" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(useSettingsStore.getState().open).toBe(true));
    expect(useOverlayStore.getState().commandPaletteOpen).toBe(false);
    act(() => useSettingsStore.getState().setOpen(false));
  });
});

describe("settings dialog", () => {
  it("writes nothing until saved, and Vazgeç takes the draft back", async () => {
    useSettingsStore.setState({ rssInterval: 5 });
    render(<SettingsDialog />);
    act(() => useSettingsStore.getState().setOpen(true));
    fireEvent.click(screen.getByRole("button", { name: "15 dk" }));
    expect(useSettingsStore.getState().rssInterval).toBe(5);
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(screen.queryByRole("button", { name: "Ayarları kaydet" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "15 dk" }));
    fireEvent.click(screen.getByRole("button", { name: "Ayarları kaydet" }));
    await waitFor(() => expect(useSettingsStore.getState()).toMatchObject({ rssInterval: 15, open: false }));
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ "rss.interval": "15" });
  });
});

describe("events panel", () => {
  it("offers a retry on failure instead of saying there are none", () => {
    useEventStore.setState({ events: [], loaded: false, loading: false, failed: true });
    render(<EventPanel />);
    expect(screen.getByRole("alert")).toHaveTextContent("Olaylar alınamadı");
    expect(screen.queryByText(/Olay yok/)).toBeNull();
  });
});

describe("custom broadcast", () => {
  it("says a link is not a broadcast and plays nothing in its place", () => {
    const { container } = render(<MediaPanel />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "custom" } });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "https://example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Yayını aç" }));
    expect(screen.getByText(/YouTube yayını değil/)).toBeInTheDocument();
    expect(container.querySelector("iframe")).toBeNull();
  });
});

describe("asking, telling and failing", () => {
  it("resolves false when a confirmation is dismissed", async () => {
    render(<ConfirmDialog />);
    const answer = confirmAction({ title: "Silinsin mi?", body: "Geri alınamaz.", confirmLabel: "Sil" });
    fireEvent.click(await screen.findByRole("button", { name: "Vazgeç" }));
    await expect(answer).resolves.toBe(false);
  });
  it("announces an error at once", () => {
    render(<ToastContainer />);
    act(() => {
      showToast("Yedek alınamadı.", "error");
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Yedek alınamadı.");
  });
  it("keeps the rest of the page when one part breaks", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // jsdom prints the thrown error's stack unless the page handles it.
    const handled = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener("error", handled);
    const Broken = () => {
      throw new Error("x");
    };
    render(
      <>
        <ErrorBoundary name="Harita">
          <Broken />
        </ErrorBoundary>
        <p>şerit</p>
      </>
    );
    expect(screen.getByText("şerit")).toBeInTheDocument();
    expect(screen.getByText(/Harita/)).toBeInTheDocument();
    window.removeEventListener("error", handled);
    quiet.mockRestore();
  });
});

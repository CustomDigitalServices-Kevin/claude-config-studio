import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "./App";
import { initialAnswers } from "./data/defaults";
import * as community from "./lib/community";
import * as permalink from "./lib/permalink";
import { clearAnswers, loadAnswers, saveAnswers } from "./lib/persist";
import { saveSnapshot } from "./lib/snapshots";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  history.replaceState(null, "", "/");
});

it("keeps generation and snapshots accessible when storage access is denied", async () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.useFakeTimers();
  render(<App />);
  fireEvent.change(screen.getByPlaceholderText("mon-dossier"), { target: { value: "in-memory" } });
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(screen.getByText(/Sauvegarde locale indisponible/)).toBeVisible();
  expect(screen.getByText(/# in-memory/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Snapshots" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(() => clearAnswers()).not.toThrow();
});

it("preserves imported note lines when editing and saving the draft", async () => {
  const memoryNote = "A\n".repeat(209) + "B";
  saveAnswers({ ...initialAnswers(), memoryNote });
  vi.useFakeTimers();
  render(<App />);
  fireEvent.click(screen.getByText("Outils tiers"));
  const note = screen.getByRole("textbox", { name: /Autre base de connaissances/ });
  expect(note).toHaveValue(memoryNote);
  fireEvent.change(note, { target: { value: memoryNote + "C" } });
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(loadAnswers()?.memoryNote).toBe(memoryNote + "C");
});

function chooseSharedLink(accept: boolean) {
  const dialog = screen.getByRole("dialog", { name: /Ouvrir cette config/ });
  const name = accept ? "Ouvrir dans le Studio" : "Garder le brouillon";
  fireEvent.click(within(dialog).getByRole("button", { name }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
}

it("keeps the local draft and removes a declined permalink", async () => {
  const draft = { ...initialAnswers(), projectName: "local" };
  saveAnswers(draft);
  history.replaceState(null, "", "/?view=1#c=shared");
  vi.spyOn(permalink, "decodeAnswers").mockResolvedValue({ ...draft, projectName: "shared" });
  vi.useFakeTimers();
  await act(async () => {
    render(<App />);
  });
  chooseSharedLink(false);
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(location.hash).toBe("");
  expect(location.search).toBe("?view=1");
  expect(screen.getByPlaceholderText("mon-dossier")).toHaveValue("local");
  expect(loadAnswers()).toEqual(draft);
});

it("confirms a shared link when another tab saved a draft after mount", async () => {
  vi.useFakeTimers();
  vi.spyOn(permalink, "decodeAnswers").mockResolvedValue({ ...initialAnswers(), projectName: "B" });
  render(<App />);
  const draft = { ...initialAnswers(), projectName: "A" };
  expect(saveAnswers(draft)).toBe(true);
  history.replaceState(null, "", "/#c=shared");
  await act(async () => {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  chooseSharedLink(false);
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(screen.getByPlaceholderText("mon-dossier")).toHaveValue("A");
  expect(location.hash).toBe("");
  expect(loadAnswers()).toEqual(draft);
});

async function applyCommunityConfig() {
  vi.spyOn(community, "fetchSharedConfigs").mockResolvedValue({
    configs: [
      {
        id: "b",
        title: "Project B",
        description: "Shared project",
        locale: "fr",
        permalink: "shared",
        authorName: "Team",
        createdAt: "2026-07-01T10:00:00Z",
      },
    ],
    page: 1,
    pageSize: 20,
    total: 1,
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Communauté" }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir dans le Studio" }));
  });
}

it("applies links, snapshots and community configs without prompting after a saved reset", async () => {
  vi.useFakeTimers();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const shared = { ...initialAnswers(), projectName: "B" };
  vi.spyOn(permalink, "decodeAnswers").mockResolvedValue(shared);
  saveSnapshot("Version B", shared);
  for (const source of ["snapshot", "community", "link"]) {
    expect(saveAnswers(initialAnswers())).toBe(true);
    const view = render(<App />);
    if (source === "snapshot") {
      fireEvent.click(screen.getByRole("button", { name: "Snapshots" }));
      fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));
    } else if (source === "community") {
      await applyCommunityConfig();
    } else {
      history.replaceState(null, "", "/#c=shared");
      await act(async () => {
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    }
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(loadAnswers()).toEqual(shared);
    view.unmount();
  }
});

it.each(["community", "snapshot"])(
  "confirms %s replacement of a draft saved by another tab",
  async (source) => {
    vi.useFakeTimers();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const draft = { ...initialAnswers(), projectName: "A" };
    const shared = { ...initialAnswers(), projectName: "B" };
    render(<App />);
    expect(saveAnswers(draft)).toBe(true);
    if (source === "snapshot") {
      saveSnapshot("Version B", shared);
      fireEvent.click(screen.getByRole("button", { name: "Snapshots" }));
      fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));
    } else {
      vi.spyOn(permalink, "decodeAnswers").mockResolvedValue(shared);
      await applyCommunityConfig();
    }
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(confirm).toHaveBeenCalledOnce();
    expect(loadAnswers()).toEqual(draft);
  },
);

it("edits the latest saved guardrails after declining a snapshot", async () => {
  vi.useFakeTimers();
  const draft = { ...initialAnswers(), rules: ["green-flag" as const] };
  saveAnswers(draft);
  saveSnapshot("Version B", { ...draft, projectName: "B" });
  render(<App />);
  const latest = { ...draft, rules: [] };
  expect(saveAnswers(latest)).toBe(true);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(screen.getByRole("button", { name: "Snapshots" }));
  fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));
  expect(confirm).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
  fireEvent.change(screen.getByLabelText("Auteur"), { target: { value: "Alice" } });
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(loadAnswers()).toEqual({ ...latest, author: "Alice" });
});

it("keeps the shared link until an explicit choice after switching tabs", async () => {
  vi.useFakeTimers();
  const draft = { ...initialAnswers(), projectName: "A" };
  const shared = { ...draft, projectName: "B" };
  saveAnswers(draft);
  history.replaceState(null, "", "/#c=shared");
  vi.spyOn(permalink, "decodeAnswers").mockResolvedValue(shared);
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  vi.spyOn(window, "confirm").mockReturnValue(false);
  await act(async () => {
    render(<App />);
  });
  const choice = screen.getByRole("dialog");
  for (const state of ["hidden", "visible"] as const) {
    visibility.mockReturnValue(state);
    fireEvent(document, new Event("visibilitychange"));
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(location.hash).toBe("#c=shared");
    expect(loadAnswers()).toEqual(draft);
  }
  expect(choice).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Ouvrir dans le Studio" }));
  expect(choice).not.toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(loadAnswers()).toEqual(shared);
});

it("keeps a background permalink pending until the tab becomes visible", async () => {
  vi.useFakeTimers();
  const draft = { ...initialAnswers(), projectName: "A" };
  const shared = { ...draft, projectName: "B" };
  saveAnswers(draft);
  history.replaceState(null, "", "/#c=shared");
  vi.spyOn(permalink, "decodeAnswers").mockResolvedValue(shared);
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  await act(async () => {
    render(<App />);
  });
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(location.hash).toBe("#c=shared");
  expect(loadAnswers()).toEqual(draft);
  visibility.mockReturnValue("visible");
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  chooseSharedLink(true);
  expect(screen.getByPlaceholderText("mon-dossier")).toHaveValue("B");
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(loadAnswers()).toEqual(shared);
});

it("does not overwrite a newer draft from another tab after declining a slow link", async () => {
  const draft = { ...initialAnswers(), projectName: "A" };
  saveAnswers(draft);
  history.replaceState(null, "", "/#c=shared");
  vi.useFakeTimers();
  vi.spyOn(permalink, "decodeAnswers").mockImplementation(
    () => new Promise((resolve) => setTimeout(() => resolve({ ...draft, projectName: "B" }), 1000)),
  );
  render(<App />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  const newer = { ...draft, projectName: "A2" };
  saveAnswers(newer);
  const write = vi.spyOn(Storage.prototype, "setItem");
  await act(() => vi.advanceTimersByTimeAsync(900));
  chooseSharedLink(false);
  expect(screen.getByPlaceholderText("mon-dossier")).toHaveValue("A2");
  await act(() => vi.advanceTimersByTimeAsync(500));
  window.dispatchEvent(new Event("pagehide"));
  expect(write).not.toHaveBeenCalled();
  expect(loadAnswers()).toEqual(newer);
});

it("cancels a slow link and persists an edit before decoding completes", async () => {
  const draft = { ...initialAnswers(), projectName: "A" };
  saveAnswers(draft);
  history.replaceState(null, "", "/#c=shared");
  vi.useFakeTimers();
  vi.spyOn(permalink, "decodeAnswers").mockImplementation(
    () => new Promise((resolve) => setTimeout(() => resolve({ ...draft, projectName: "B" }), 1000)),
  );
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<App />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  const field = screen.getByPlaceholderText("mon-dossier");
  fireEvent.change(field, { target: { value: "C" } });
  expect(location.hash).toBe("");
  await act(() => vi.advanceTimersByTimeAsync(800));
  expect(loadAnswers()?.projectName).toBe("C");
  fireEvent.change(field, { target: { value: "C2" } });
  window.dispatchEvent(new Event("pagehide"));
  expect(loadAnswers()?.projectName).toBe("C2");
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(field).toHaveValue("C2");
});

it("suspends autosave until a shared draft is accepted", async () => {
  const draft = { ...initialAnswers(), projectName: "local" };
  const shared = { ...draft, projectName: "shared" };
  saveAnswers(draft);
  history.replaceState(null, "", "/#c=shared");
  vi.useFakeTimers();
  vi.spyOn(permalink, "decodeAnswers").mockImplementation(
    () => new Promise((resolve) => setTimeout(() => resolve(shared), 1000)),
  );
  const write = vi.spyOn(Storage.prototype, "setItem");
  render(<App />);
  await act(() => vi.advanceTimersByTimeAsync(900));
  window.dispatchEvent(new Event("pagehide"));
  expect(write).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(100));
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(write).not.toHaveBeenCalled();
  chooseSharedLink(true);
  expect(location.hash).toBe("#c=shared");
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(loadAnswers()).toEqual(shared);
});

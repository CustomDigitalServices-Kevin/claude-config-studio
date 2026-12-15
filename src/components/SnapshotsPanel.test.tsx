import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { SnapshotsPanel } from "./SnapshotsPanel";
import { defaultRulesForProfile } from "../data/profiles";
import { saveAnswers, loadAnswers } from "../lib/persist";
import { saveSnapshot, SNAPSHOTS_KEY } from "../lib/snapshots";
import type { Answers } from "../types";

const baseAnswers: Answers = {
  projectName: "demo",
  author: "",
  org: "",
  authorRole: "",
  companyId: "",
  responseStyle: "",
  language: "fr",
  profiles: ["dev"],
  depth: "n0",
  sectors: [],
  stacks: ["web-ts"],
  rules: defaultRulesForProfile("dev"),
  rigor: "standard",
  hooks: [],
  tools: [],
  skills: [],
  agents: [],
  mcpServers: [],
  toolRules: [],
  ruleOptions: {},
  rulesAsSkills: false,
  memoryNote: "",
  advanced: {
    model: "",
    autoMemory: true,
    outputStyle: "",
    permissionMode: "",
    fallbackModel: "",
    responseLanguage: "",
    attribution: "",
  },
  workflow: {
    defaultBehavior: "act",
    advisor: { enabled: false, model: "" },
    orchestration: false,
  },
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function compareNotes(left: string, right: string) {
  const a = saveSnapshot("First", { ...baseAnswers, memoryNote: left });
  const b = saveSnapshot("Second", { ...baseAnswers, memoryNote: right });
  render(<SnapshotsPanel lang="en" answers={baseAnswers} onApply={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Compare" }));
  const [first, second] = screen.getAllByRole("combobox");
  fireEvent.change(first, { target: { value: a.id } });
  fireEvent.change(second, { target: { value: b.id } });
}

it("treats line ending changes as identical in snapshot file status", () => {
  compareNotes("A\rB", "A\nB");
  expect(screen.getByText("Both versions generate identical files.")).toBeVisible();
});

it("shows newly added note content when a snapshot first exceeds the line limit", () => {
  compareNotes("Short", "Note\n".repeat(119) + "End of guide");
  const file = screen.getByRole("button", { name: /user-content\.md.*added/i });
  expect(file).toBeEnabled();
  fireEvent.click(file);
  const added = screen.getByText("End of guide");
  expect(added).toBeVisible();
  expect(within(added).getByText("+")).toBeVisible();
});

it("shows the added import when comparing two long notes", () => {
  const note = "Note\n".repeat(119) + "End";
  compareNotes(note, note + "\n@../docs/team-guide.md");
  const file = screen.getByRole("button", { name: /user-content\.md/ });
  expect(file).toBeEnabled();
  fireEvent.click(file);
  const added = screen.getByText("@../docs/team-guide.md");
  expect(added).toBeVisible();
  expect(within(added).getByText("+")).toBeVisible();
});

it("shows both changed lines when two 1010-line guides differ on one line", () => {
  const guide = "Before\n".repeat(504) + "Original" + "\nAfter".repeat(505);
  compareNotes(guide, guide.replace("Original", "Revised"));
  fireEvent.click(screen.getByText(".claude/user-content.md"));
  expect(within(screen.getByText("Original")).getByText("-")).toBeVisible();
  expect(within(screen.getByText("Revised")).getByText("+")).toBeVisible();
});

it("shows the first different line for oversized snapshot comparisons", () => {
  const prefix = "A\r".repeat(1000);
  compareNotes(prefix + "B\r".repeat(1000), prefix + "C\r".repeat(1000));
  fireEvent.click(screen.getByText(".claude/user-content.md"));
  expect(screen.getByText(/First difference on line 1003\b/)).toBeVisible();
});

it("reports snapshot write failures without claiming draft storage failed", () => {
  saveSnapshot("Existing", baseAnswers);
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key === SNAPSHOTS_KEY) throw new DOMException("Full", "QuotaExceededError");
    write.call(this, key, value);
  });
  for (const lang of ["en", "fr"] as const) {
    const en = lang === "en";
    const panel = render(
      <SnapshotsPanel lang={lang} answers={baseAnswers} onApply={vi.fn()} onClose={vi.fn()} />,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Version 1" } });
    fireEvent.click(
      screen.getByRole("button", {
        name: en ? "Save current state" : "Sauvegarder l'état courant",
      }),
    );
    expect(
      screen.getByText(
        en ? "Snapshot could not be saved." : "Impossible d’enregistrer le snapshot.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("textbox")).toHaveValue("Version 1");
    fireEvent.click(screen.getByRole("button", { name: en ? "Delete" : "Supprimer" }));
    expect(
      screen.getByText(
        en ? "Snapshot could not be deleted." : "Impossible de supprimer le snapshot.",
      ),
    ).toBeVisible();
    expect(screen.getByText("Existing")).toBeVisible();
    expect(saveAnswers(baseAnswers)).toBe(true);
    expect(loadAnswers()).toEqual(baseAnswers);
    panel.unmount();
  }
});

describe("SnapshotsPanel — sauvegarde et liste (jsdom localStorage)", () => {
  it("affiche l'etat vide au depart", () => {
    render(
      <SnapshotsPanel
        lang="fr"
        answers={baseAnswers}
        onApply={() => true}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByText("Aucun snapshot enregistré pour l'instant.")).toBeInTheDocument();
  });

  it("sauvegarde l'etat courant sous un nom puis l'affiche dans la liste", () => {
    render(
      <SnapshotsPanel
        lang="fr"
        answers={baseAnswers}
        onApply={() => true}
        onClose={() => undefined}
      />,
    );
    const input = screen.getByPlaceholderText("Nom du snapshot");
    fireEvent.change(input, { target: { value: "Ma config" } });
    fireEvent.click(screen.getByText("Sauvegarder l'état courant"));

    expect(screen.getByText("Ma config")).toBeInTheDocument();
    expect(screen.queryByText("Aucun snapshot enregistré pour l'instant.")).toBeNull();
    // Persistance reelle : une nouvelle instance relit le snapshot depuis localStorage.
    cleanup();
    render(
      <SnapshotsPanel
        lang="fr"
        answers={baseAnswers}
        onApply={() => true}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByText("Ma config")).toBeInTheDocument();
  });

  it("refuse un nom vide avec un message d'erreur, sans creer de snapshot", () => {
    render(
      <SnapshotsPanel
        lang="fr"
        answers={baseAnswers}
        onApply={() => true}
        onClose={() => undefined}
      />,
    );
    fireEvent.click(screen.getByText("Sauvegarder l'état courant"));
    expect(screen.getByText("Le nom doit faire entre 1 et 60 caractères.")).toBeInTheDocument();
    expect(screen.getByText("Aucun snapshot enregistré pour l'instant.")).toBeInTheDocument();
  });

  it("applique un snapshot via onApply et ferme le panneau", () => {
    let applied: Answers | null = null;
    let closed = false;
    render(
      <SnapshotsPanel
        lang="fr"
        answers={baseAnswers}
        onApply={(next) => {
          applied = next;
          return true;
        }}
        onClose={() => {
          closed = true;
        }}
      />,
    );
    const input = screen.getByPlaceholderText("Nom du snapshot");
    fireEvent.change(input, { target: { value: "Snap A" } });
    fireEvent.click(screen.getByText("Sauvegarder l'état courant"));

    const row = screen.getByText("Snap A").closest("li");
    expect(row).not.toBeNull();
    if (row) {
      fireEvent.click(within(row).getByText("Appliquer"));
    }
    expect(applied).not.toBeNull();
    expect(closed).toBe(true);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as permalink from "../lib/permalink";
import { CommunityTab } from "./CommunityTab";
import { defaultRulesForProfile } from "../data/profiles";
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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("excludes identity from Board links unless explicitly selected", async () => {
  const answers = {
    ...baseAnswers,
    author: "Example",
    authorRole: "Writer",
    org: "Studio",
    companyId: "123",
    memoryNote: "docs",
  };
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(window, "open").mockReturnValue(null);
  const encode = vi.spyOn(permalink, "encodeAnswers").mockResolvedValue("encoded");
  render(<CommunityTab lang="en" answers={answers} onApply={vi.fn()} />);
  await screen.findByText("Board unavailable");
  const publish = screen.getByRole("button", { name: "Publish my config" });
  fireEvent.click(publish);
  expect(encode).toHaveBeenLastCalledWith({ ...baseAnswers, memoryNote: "docs" });
  fireEvent.click(screen.getByRole("checkbox", { name: /Include author/ }));
  fireEvent.click(publish);
  expect(encode).toHaveBeenLastCalledWith(answers);
});

describe("CommunityTab — degradation Board indisponible", () => {
  it("affiche l'encart d'erreur proprement quand le fetch rejette (Studio reste fonctionnel)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("network down"))),
    );

    render(<CommunityTab lang="fr" answers={baseAnswers} onApply={() => undefined} />);

    // L'encart discret apparait, sans crash : le composant reste monte et interactif.
    expect(await screen.findByText("Board indisponible")).toBeInTheDocument();
    // Le bouton de publication reste rendu (le Studio n'est pas bloque par le Board down).
    expect(screen.getAllByText("Publier ma config").length).toBeGreaterThan(0);
  });

  it("affiche l'etat de chargement (skeleton) tant que le fetch n'a pas repondu", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => undefined)),
    );
    const { container } = render(
      <CommunityTab lang="fr" answers={baseAnswers} onApply={() => undefined} />,
    );
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  });
});

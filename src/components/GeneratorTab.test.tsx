import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeneratorTab } from "./GeneratorTab";
import { buildConfig } from "../generator/buildConfig";
import type { Answers, Language } from "../types";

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
  rules: ["zero-improvisation"],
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

/** Wrapper stateful : fournit un vrai setAnswers, comme App le fait en prod. */
function Harness({ lang = "fr" }: { lang?: Language } = {}) {
  const [answers, setAnswers] = useState<Answers>(baseAnswers);
  return <GeneratorTab answers={answers} setAnswers={setAnswers} lang={lang} />;
}

afterEach(cleanup);

it("counts carriage returns in the preview and warns after moving a long note", () => {
  const answers = { ...baseAnswers, memoryNote: "first\rsecond" };
  const lines = buildConfig(answers)[0].content.split(/\r\n|[\r\n]/).length;
  const { rerender } = render(<GeneratorTab answers={answers} setAnswers={vi.fn()} lang="en" />);
  expect(screen.getByText(`${lines} lines`)).toBeVisible();
  const large: Answers = {
    ...answers,
    memoryNote: "note\r".repeat(210),
    stacks: Array(210).fill("web-ts"),
  };
  rerender(<GeneratorTab answers={large} setAnswers={vi.fn()} lang="en" />);
  expect(screen.getByText(".claude/user-content.md")).toBeInTheDocument();
  const remaining = buildConfig(large)[0].content.split(/\r\n|[\r\n]/).length;
  expect(screen.getByRole("alert")).toHaveTextContent(`${remaining} lines`);
});

it("warns with the actual line count when a layer still exceeds the limit", () => {
  const answers: Answers = { ...baseAnswers, stacks: Array(210).fill("web-ts") };
  const count = buildConfig(answers)[0].content.split("\n").length;
  expect(count).toBeGreaterThan(200);
  render(<GeneratorTab answers={answers} setAnswers={vi.fn()} lang="fr" />);
  const warning = screen.getByRole("alert");
  expect(warning).toHaveTextContent(".claude/CLAUDE.md");
  expect(warning).toHaveTextContent(`${count} lignes`);
  expect(warning).toHaveTextContent("200");
});

it("associates all identity labels and marks only the project as required", () => {
  render(<Harness />);
  expect(screen.getByLabelText("Nom du dossier de travail")).toBeRequired();
  fireEvent.change(screen.getByLabelText("Organisation"), { target: { value: "Org" } });
  fireEvent.click(screen.getByRole("button", { name: /Options avancées/ }));
  for (const name of ["Auteur", "Organisation", "Rôle / métier", "Numéro d'entreprise"]) {
    expect(screen.getByRole("textbox", { name })).not.toBeRequired();
  }
});

it("preserves imported line breaks in identity and template controls", () => {
  const answers: Answers = {
    ...baseAnswers,
    author: "Alice\nMartin",
    rules: ["green-flag"],
    ruleOptions: { "green-flag.headerText": "{name}\n{date}" },
  };
  render(<GeneratorTab answers={answers} setAnswers={vi.fn()} lang="en" />);
  expect(screen.getByLabelText("Author")).toHaveValue(answers.author);
  fireEvent.click(screen.getByText("Guardrails"));
  expect(screen.getByLabelText("Header template")).toHaveValue("{name}\n{date}");
});

it("names the response style group and exposes the selected card", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: /Options avancées/ }));
  const group = within(screen.getByRole("group", { name: "Style de réponses" }));
  fireEvent.click(group.getByRole("button", { name: /Concis/, pressed: false }));
  expect(group.getByRole("button", { pressed: true })).toHaveAccessibleName(/Concis/);
});

it("describes local settings validation in both languages", () => {
  for (const lang of ["fr", "en"] as const) {
    const view = render(<Harness lang={lang} />);
    fireEvent.click(screen.getByText(lang === "fr" ? "Settings avancés" : "Advanced settings"));
    expect(
      screen.getAllByText(lang === "fr" ? /schéma Zod local/ : /local Zod schema/),
    ).toHaveLength(2);
    expect(screen.queryByText(/sch[eé]ma officiel|official schema/)).not.toBeInTheDocument();
    view.unmount();
  }
});

it("associates the rule template input with its visible label", () => {
  render(<Harness lang="en" />);
  fireEvent.click(screen.getByText("Guardrails"));
  fireEvent.click(screen.getByRole("button", { name: /Green flag \(context freshness\)/ }));
  expect(screen.getByLabelText("Header template")).toHaveValue("{name} - {date} :");
});

it("names the icon group and exposes its active choice", () => {
  render(<Harness lang="en" />);
  fireEvent.click(screen.getByText("Guardrails"));
  fireEvent.click(screen.getByRole("button", { name: /Green flag \(context freshness\)/ }));
  const group = within(screen.getByRole("group", { name: "Leading icon" }));
  expect(group.getByRole("button", { pressed: true })).toHaveAccessibleName(/Green check/);
  fireEvent.click(group.getByRole("button", { name: /Green dot/, pressed: false }));
  expect(group.getByRole("button", { pressed: true })).toHaveAccessibleName(/Green dot/);
});

describe("GeneratorTab navigation", () => {
  const NAV_LABELS = [
    "Identité",
    "Profils & structure",
    "Langue, rigueur & stack",
    "Garde-fous",
    "Hooks",
    "Outils tiers",
    "Skills",
    "Agents",
    "Workflow",
    "Settings avancés",
  ];

  it("affiche exactement les dix entrees du rail de navigation", () => {
    render(<Harness />);
    for (const label of NAV_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    const rail = screen.getByRole("navigation", { name: "Sections" });
    expect(within(rail).getAllByRole("button")).toHaveLength(NAV_LABELS.length);
  });

  const NAV_LABELS_EN = [
    "Identity",
    "Profiles & structure",
    "Language, rigor & stack",
    "Guardrails",
    "Hooks",
    "Third-party tools",
    "Skills",
    "Agents",
    "Workflow",
    "Advanced settings",
  ];

  it("affiche les labels EN dans le rail quand lang=en (chrome pilote par le toggle header)", () => {
    render(<Harness lang="en" />);
    const rail = screen.getByRole("navigation", { name: "Sections" });
    for (const label of NAV_LABELS_EN) {
      expect(within(rail).getByText(label)).toBeInTheDocument();
    }
    // Le rail FR ne fuit pas : le libelle FR distinctif est absent en mode EN.
    expect(within(rail).queryByText("Identité")).toBeNull();
    expect(within(rail).queryByText("Settings avancés")).toBeNull();
  });

  it("ouvre la section Identite par defaut (champ Nom du projet)", () => {
    render(<Harness />);
    expect(screen.getByText("Nom du dossier de travail")).toBeInTheDocument();
  });

  it("change de section au clic et demonte la precedente", () => {
    render(<Harness />);
    expect(screen.getByText("Nom du dossier de travail")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Hooks"));
    expect(screen.getByText("Hooks (opt-in)")).toBeInTheDocument();
    expect(screen.queryByText("Nom du dossier de travail")).toBeNull();

    fireEvent.click(screen.getByText("Profils & structure"));
    expect(screen.getByText("Profils d'usage")).toBeInTheDocument();
    expect(screen.queryByText("Hooks (opt-in)")).toBeNull();
  });
});

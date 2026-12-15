import { useMemo, useState, type ComponentType, type Dispatch, type SetStateAction } from "react";
import type { Answers, GeneratedFile, Language, Localized } from "../types";
import { pick } from "../types";
import { CHROME } from "../i18n/chrome";
import { buildConfig, MAX_CLAUDE_MD_LINES } from "../generator/buildConfig";
import { countLines } from "../generator/text";
import { DownloadButton } from "./DownloadButton";
import { GeneratorError } from "./GeneratorError";
import { OptionCard } from "./OptionCard";
import { PRESETS, applyPreset } from "../data/presets";
import { Card } from "./primitives";
import { Preview } from "./Preview";
import { SectionNav, type NavItem } from "./SectionNav";
import { SectionShell } from "./SectionShell";
import { IdentitySection } from "./IdentitySection";
import { ProfilesSection } from "./ProfilesSection";
import { PreferencesSection } from "./PreferencesSection";
import { GuardrailsSection } from "./GuardrailsSection";
import { HooksSection } from "./HooksSection";
import { ToolsSection } from "./ToolsSection";
import { SkillsSection } from "./SkillsSection";
import { AgentsSection } from "./AgentsSection";
import { SettingsSection } from "./SettingsSection";
import { WorkflowSection } from "./WorkflowSection";
import type { SectionProps } from "./sectionShared";

type SectionId =
  | "identity"
  | "profiles"
  | "preferences"
  | "guardrails"
  | "hooks"
  | "tools"
  | "skills"
  | "agents"
  | "workflow"
  | "settings";

interface Section {
  id: SectionId;
  label: Localized;
  title: Localized;
  subtitle: Localized;
  Component: ComponentType<SectionProps>;
}

const SECTIONS: Section[] = [
  { id: "identity", ...CHROME.sections.identity, Component: IdentitySection },
  { id: "profiles", ...CHROME.sections.profiles, Component: ProfilesSection },
  { id: "preferences", ...CHROME.sections.preferences, Component: PreferencesSection },
  { id: "guardrails", ...CHROME.sections.guardrails, Component: GuardrailsSection },
  { id: "hooks", ...CHROME.sections.hooks, Component: HooksSection },
  { id: "tools", ...CHROME.sections.tools, Component: ToolsSection },
  { id: "skills", ...CHROME.sections.skills, Component: SkillsSection },
  { id: "agents", ...CHROME.sections.agents, Component: AgentsSection },
  { id: "workflow", ...CHROME.sections.workflow, Component: WorkflowSection },
  { id: "settings", ...CHROME.sections.settings, Component: SettingsSection },
];

export function GeneratorTab({
  answers,
  setAnswers,
  lang,
}: {
  answers: Answers;
  setAnswers: Dispatch<SetStateAction<Answers>>;
  lang: Language;
}) {
  const [activeSection, setActiveSection] = useState<SectionId>("identity");
  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);

  const { files, error } = useMemo<{ files: GeneratedFile[]; error: Error | null }>(() => {
    try {
      return { files: buildConfig(answers), error: null };
    } catch (err) {
      console.error("[buildConfig] generation du .claude echouee", err);
      return { files: [], error: err instanceof Error ? err : new Error(String(err)) };
    }
  }, [answers]);

  const activeIndex = Math.max(
    0,
    SECTIONS.findIndex((s) => s.id === activeSection),
  );
  const active = SECTIONS[activeIndex] ?? SECTIONS[0];
  const ActiveComponent = active.Component;
  const oversized = files
    .filter((file) => file.path.endsWith("/CLAUDE.md"))
    .map((file) => ({ path: file.path, lines: countLines(file.content) }))
    .filter((file) => file.lines > MAX_CLAUDE_MD_LINES);
  const navItems: NavItem[] = SECTIONS.map((s) => ({ id: s.id, label: pick(s.label, lang) }));

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[208px_minmax(0,1fr)_minmax(0,1fr)]">
      {/* Rail de navigation */}
      <div className="min-h-0 overflow-y-auto border-b border-ink-700 bg-ink-900 lg:border-b-0 lg:border-r">
        <SectionNav
          items={navItems}
          active={activeSection}
          onSelect={(id) => {
            const next = SECTIONS.find((s) => s.id === id);
            if (next) setActiveSection(next.id);
          }}
        />
      </div>

      {/* Section active */}
      <div className="min-h-0 overflow-y-auto px-5 py-6">
        {oversized.map(({ path, lines }) => (
          <p key={path} role="alert" className="mb-4 text-sm text-amber-flag">
            {path} ({lines} {pick(CHROME.preview.lines, lang)}){" "}
            {pick(CHROME.preview.overLimit, lang)} {MAX_CLAUDE_MD_LINES}{" "}
            {pick(CHROME.preview.lines, lang)}.
          </p>
        ))}
        {/* Barre compacte de telechargement, visible seulement sous lg (la colonne preview
            desktop est masquee en dessous de 1024px, donc le bouton du preview y est inaccessible). */}
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-ink-700 bg-ink-900 px-4 py-3 lg:hidden">
          <span className="text-xs text-ink-400">
            {files.length} {pick(CHROME.preview.files, lang)}
          </span>
          <DownloadButton files={files} answers={answers} lang={lang} disabled={error !== null} />
        </div>
        {error && (
          <div className="mb-4 lg:hidden">
            <GeneratorError error={error} lang={lang} />
          </div>
        )}

        {/* Bloc "Depart rapide" : presets metier, en tete de la section Identite uniquement.
            Pas une entree du rail (le test de comptage du rail ne doit pas le voir). */}
        {activeSection === "identity" && (
          <div className="mb-5">
            <p className="text-sm font-semibold text-ink-200">{pick(CHROME.presets.title, lang)}</p>
            <p className="mb-3 mt-1 text-xs leading-relaxed text-ink-400">
              {pick(CHROME.presets.subtitle, lang)}
            </p>
            <div
              role="group"
              aria-label={pick(CHROME.presets.title, lang)}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3"
            >
              {PRESETS.map((preset) => (
                <OptionCard
                  key={preset.id}
                  title={pick(preset.name, lang)}
                  subtitle={pick(preset.description, lang)}
                  hue={preset.hue}
                  selected={appliedPreset === preset.id}
                  onClick={() => {
                    setAnswers((prev) => applyPreset(prev, preset));
                    setAppliedPreset(preset.id);
                  }}
                />
              ))}
            </div>
          </div>
        )}

        <SectionShell
          index={activeIndex + 1}
          title={pick(active.title, lang)}
          subtitle={pick(active.subtitle, lang)}
        >
          <ActiveComponent answers={answers} setAnswers={setAnswers} lang={lang} />
        </SectionShell>
      </div>

      {/* Preview */}
      <div className="hidden min-h-0 border-l border-ink-700 bg-ink-900 lg:block">
        <Card className="m-0 h-full rounded-none border-0">
          <Preview files={files} answers={answers} lang={lang} error={error} />
        </Card>
      </div>
    </div>
  );
}

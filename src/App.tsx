import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ChangeEvent,
  type SetStateAction,
} from "react";
import { GeneratorTab } from "./components/GeneratorTab";
import { MarketplacesTab } from "./components/MarketplacesTab";
import { McpServersTab } from "./components/McpServersTab";
import { CommunityTab } from "./components/CommunityTab";
import { SnapshotsPanel } from "./components/SnapshotsPanel";
import { cn } from "./components/primitives";
import { initialAnswers } from "./data/defaults";
import { loadAnswers, saveAnswers, clearAnswers } from "./lib/persist";
import { encodeAnswers, decodeAnswers } from "./lib/permalink";
import { parseManifestJson, parseManifestZip } from "./lib/manifest";
import { pick, type Answers, type Language } from "./types";
import { CHROME } from "./i18n/chrome";

type Tab = "generator" | "marketplaces" | "mcp" | "community";

const TAB_LABELS: Record<Tab, Record<Language, string>> = {
  generator: { fr: "Générateur .claude", en: ".claude generator" },
  marketplaces: { fr: "Marketplaces", en: "Marketplaces" },
  mcp: { fr: "MCP Serveurs", en: "MCP Servers" },
  community: { fr: "Communauté", en: "Community" },
};

const TAB_ORDER: Tab[] = ["generator", "marketplaces", "mcp", "community"];

const SUBTITLE: Record<Language, string> = {
  fr: "Générateur de configuration .claude + catalogue marketplaces et outils Claude Code",
  en: ".claude configuration generator + catalog of Claude Code marketplaces and tools",
};

function currentPermalink() {
  const hash = window.location.hash;
  return hash.startsWith("#c=") ? hash : "";
}

export function App() {
  const [tab, setTab] = useState<Tab>("generator");
  const [lang, setLang] = useState<Language>("fr");
  const [answers, setAnswers] = useState<Answers>(() => loadAnswers() ?? initialAnswers());
  const [pendingLink, setPendingLink] = useState(currentPermalink);
  const [linkChoice, setLinkChoice] = useState<Answers | null>(null);
  const dirty = useRef(false);
  const revision = useRef(0);
  const [copied, setCopied] = useState(false);
  const [storageError, setStorageError] = useState(() => {
    try {
      return !window.localStorage;
    } catch {
      return true;
    }
  });
  const [importError, setImportError] = useState<string | null>(null);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const finishLink = useEffectEvent((hash: string, decoded: Answers | null) => {
    if (window.location.hash === hash && decoded) {
      if (hasDraft(decoded)) setLinkChoice(decoded);
      else acceptLink(decoded);
    } else {
      setPendingLink("");
    }
  });

  useEffect(() => {
    function onHashChange() {
      revision.current += 1;
      setLinkChoice(null);
      setPendingLink(currentPermalink());
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!pendingLink) return;
    let cancelled = false;
    let resume: (() => void) | undefined;
    void decodeAnswers(pendingLink.slice(3)).then((decoded) => {
      if (cancelled) return;
      if (document.visibilityState === "hidden") {
        resume = () => finishLink(pendingLink, decoded);
        document.addEventListener("visibilitychange", resume, { once: true });
      } else {
        finishLink(pendingLink, decoded);
      }
    });
    return () => {
      cancelled = true;
      if (resume) document.removeEventListener("visibilitychange", resume);
    };
  }, [pendingLink]);

  // Flush pending changes on reload, but never while the link decision is pending.
  useEffect(() => {
    if (pendingLink || !dirty.current) return;
    function cancel() {
      clearTimeout(id);
      window.removeEventListener("pagehide", save);
    }
    function save() {
      cancel();
      const saved = saveAnswers(answers);
      dirty.current = !saved;
      setStorageError(!saved);
    }
    const id = setTimeout(save, 500);
    window.addEventListener("pagehide", save);
    return cancel;
  }, [answers, pendingLink]);

  function clearPermalinkHash() {
    if (window.location.hash.startsWith("#c=")) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }

  function editAnswers(next: SetStateAction<Answers>) {
    revision.current += 1;
    dirty.current = true;
    setLinkChoice(null);
    setPendingLink("");
    clearPermalinkHash();
    setAnswers(next);
  }

  function hasDraft(link?: Answers) {
    const saved = loadAnswers();
    if (link && JSON.stringify(link) === JSON.stringify(saved)) return false;
    const initial = JSON.stringify(initialAnswers());
    return (
      JSON.stringify(answers) !== initial || (saved !== null && JSON.stringify(saved) !== initial)
    );
  }

  function keepDraft() {
    if (dirty.current) return;
    const latest = loadAnswers();
    if (latest) setAnswers(latest);
  }

  function acceptLink(next: Answers) {
    dirty.current = true;
    setAnswers(next);
    setLinkChoice(null);
    setPendingLink("");
  }

  function declineLink() {
    keepDraft();
    clearPermalinkHash();
    setLinkChoice(null);
    setPendingLink("");
  }

  function overwriteAnswers(next: Answers, confirmMessage: string): boolean {
    if (hasDraft() && !window.confirm(confirmMessage)) {
      keepDraft();
      return false;
    }
    editAnswers(next);
    return true;
  }

  function onReset() {
    if (!window.confirm(pick(CHROME.studio.resetConfirm, lang))) {
      return;
    }
    clearAnswers();
    editAnswers(initialAnswers());
  }

  async function onCopyLink() {
    try {
      const start = revision.current;
      const encoded = await encodeAnswers(answers);
      if (start !== revision.current) return;
      window.history.replaceState(null, "", `#c=${encoded}`);
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error("[permalink] copy failed", err);
    }
  }

  async function onImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    setImportError(null);
    const imported = file.name.toLowerCase().endsWith(".zip")
      ? await parseManifestZip(await file.arrayBuffer())
      : parseManifestJson(await file.text());
    if (imported) {
      editAnswers(imported);
    } else {
      setImportError(pick(CHROME.studio.importInvalid, lang));
      window.setTimeout(() => setImportError(null), 3000);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-ink-700 bg-ink-900 px-5 py-3">
        <img src="./favicon.svg" alt="" className="h-7 w-7" />
        <div className="leading-tight">
          <h1 className="text-base font-semibold text-ink-100">Claude Config Studio</h1>
          <p className="text-xs text-ink-400">{SUBTITLE[lang]}</p>
        </div>

        <div className="ml-auto flex items-center gap-3">
          {/* Actions studio (persistance / permalien / import). Cluster autonome, cf B3. */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.zip"
            className="hidden"
            onChange={onImportFile}
          />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-ink-700 px-3 py-1.5 text-sm text-ink-300 transition hover:bg-ink-800 hover:text-ink-100"
            >
              {pick(CHROME.studio.import, lang)}
            </button>
            <button
              type="button"
              onClick={onCopyLink}
              disabled={Boolean(pendingLink)}
              className="rounded-lg border border-ink-700 px-3 py-1.5 text-sm text-ink-300 transition hover:bg-ink-800 hover:text-ink-100"
            >
              {copied ? pick(CHROME.studio.linkCopied, lang) : pick(CHROME.studio.copyLink, lang)}
            </button>
            <button
              type="button"
              onClick={onReset}
              className="rounded-lg border border-ink-700 px-3 py-1.5 text-sm text-ink-300 transition hover:bg-ink-800 hover:text-ink-100"
            >
              {pick(CHROME.studio.reset, lang)}
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.focus();
                setSnapshotsOpen(true);
              }}
              className="rounded-lg border border-ink-700 px-3 py-1.5 text-sm text-ink-300 transition hover:bg-ink-800 hover:text-ink-100"
            >
              {pick(CHROME.snapshots.button, lang)}
            </button>
            {importError && <span className="text-xs text-amber-flag">{importError}</span>}
          </div>
          <a
            href="https://custom-digital-services.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-lg bg-clay-500 px-3 py-1.5 text-sm font-semibold text-ink-950 transition hover:bg-clay-400"
          >
            Custom Digital Services
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 17L17 7M9 7h8v8" />
            </svg>
          </a>
          <div className="flex overflow-hidden rounded-lg border border-ink-700">
            {(["fr", "en"] as Language[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={cn(
                  "px-2.5 py-1 text-xs transition",
                  lang === l ? "bg-clay-500/20 text-clay-300" : "text-ink-400 hover:text-ink-200",
                )}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <nav className="flex gap-1">
            {TAB_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm transition",
                  tab === id
                    ? "bg-clay-500/15 text-clay-300"
                    : "text-ink-400 hover:bg-ink-800 hover:text-ink-200",
                )}
              >
                {TAB_LABELS[id][lang]}
                {id === "mcp" && answers.mcpServers.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-clay-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-clay-300">
                    {answers.mcpServers.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {storageError && (
        <p role="status" className="px-5 py-2 text-sm text-amber-flag">
          {pick(CHROME.studio.storageError, lang)}
        </p>
      )}
      <main className="min-h-0 flex-1 overflow-hidden">
        {tab === "generator" && (
          <GeneratorTab answers={answers} setAnswers={editAnswers} lang={lang} />
        )}
        {tab === "marketplaces" && (
          <div className="h-full overflow-y-auto">
            <MarketplacesTab lang={lang} profiles={answers.profiles} />
          </div>
        )}
        {tab === "mcp" && (
          <div className="h-full overflow-y-auto">
            <McpServersTab lang={lang} answers={answers} setAnswers={editAnswers} />
          </div>
        )}
        {tab === "community" && (
          <div className="h-full overflow-y-auto">
            <CommunityTab
              lang={lang}
              answers={answers}
              onApply={(next) => {
                if (overwriteAnswers(next, pick(CHROME.community.openConfirm, lang))) {
                  setTab("generator");
                }
              }}
            />
          </div>
        )}
      </main>

      {linkChoice && (
        <dialog
          ref={(dialog) => {
            if (!dialog || dialog.open) return;
            if (dialog.showModal) dialog.showModal();
            else dialog.open = true;
          }}
          aria-labelledby="link-confirm"
          onCancel={declineLink}
          className="m-auto max-w-sm rounded-2xl border border-ink-700 bg-ink-900 p-5 text-ink-100 backdrop:bg-ink-950/70"
        >
          <p id="link-confirm">{pick(CHROME.community.openConfirm, lang)}</p>
          <div className="mt-4 flex justify-end gap-3 text-sm">
            <button
              type="button"
              onClick={declineLink}
              className="rounded-lg border border-ink-700 px-3 py-2"
            >
              {pick(CHROME.studio.keepDraft, lang)}
            </button>
            <button
              type="button"
              onClick={() => acceptLink(linkChoice)}
              className="rounded-lg bg-clay-500 px-3 py-2 font-semibold text-ink-950"
            >
              {pick(CHROME.community.open, lang)}
            </button>
          </div>
        </dialog>
      )}
      {snapshotsOpen && (
        <SnapshotsPanel
          lang={lang}
          answers={answers}
          onApply={(next) => overwriteAnswers(next, pick(CHROME.snapshots.applyConfirm, lang))}
          onClose={() => setSnapshotsOpen(false)}
        />
      )}
    </div>
  );
}

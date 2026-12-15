# Claude Config Studio

Comment fonctionne l'outil : [article en français](https://www.custom-digital-services.com/blog/claude-config-studio-generer-configuration-claude-code/?utm_source=github&utm_medium=readme&utm_campaign=claude-config-studio) · How it works: [English article](https://www.custom-digital-services.com/en-us/blog/claude-config-studio-generer-configuration-claude-code/?utm_source=github&utm_medium=readme&utm_campaign=claude-config-studio)

A static web generator for Claude Code `.claude` configurations, with a verified
catalog of plugin marketplaces and companion tools. The wizard, template engine
and ZIP archive run in the browser. The Community tab uses an external Board.

Live app: https://claude-config.custom-digital-services.fr

![CI](https://github.com/CustomDigitalServices-Kevin/claude-config-studio/actions/workflows/ci.yml/badge.svg)

<!-- screenshot -->

## What it does

The app has four tabs.

**1. `.claude` generator.** A wizard with a 10 section rail produces a downloadable
`.claude/` in real time (CLAUDE.md + settings.json + path scoped rules + optional
hooks) plus INSTALL.md and README.md. The sections are:

- Identity: project name, author and organization (never hard coded, always form input).
- Profiles and structure: eight usage profiles, tree depth (single root, sectors,
  or a full three level example) and seven predefined sectors.
- Language, rigor and stack: output language, strictness level and technologies.
- Guardrails: 17 configurable "rule 0" guardrails, each with a detail and adjustable parameters.
- Hooks: opt in, cross platform safe hooks only, with an OS caveat.
- Third party tools: companion tools whose detail lands in TOOLS.md.
- Skills: a sourced catalog; selecting one adds the exact install command to INSTALL.md.
- Agents: a sourced catalog of subagents, same install mechanic.
- Workflow: default behavior, an optional advisor subagent and an orchestration command.
- Advanced settings: the generator validates settings.json with its local Zod schema before export.

The result downloads as a `.zip` that also carries a `config-studio.json` manifest,
so a configuration can be re imported later (drag the `.json` or the whole `.zip`).

**2. Marketplaces.** A verified catalog of Claude Code plugin marketplaces (official
and community), each plugin annotated with what it is, what it does and when to use it.

**3. MCP Servers.** A catalog of well known MCP servers with the real connection
mechanism for each.

**4. Community.** Browse shared configurations or open the Board to publish your own.

A live preview renders the generated files as you answer.

## Export and sharing / Export et partage

The ZIP can include the author, role, organization and company number in Markdown.
Its `config-studio.json` manifest and copied links contain **all answers**.
Publishing sends answers to the Board in the URL. It excludes those four identity
fields unless you check the box to include them. Review project names and free text
before sharing. They remain visible.

Le Markdown du ZIP peut contenir l’auteur, le rôle, l’organisation et le numéro
d’entreprise. Le manifeste `config-studio.json` et le lien copié contiennent
**toutes les réponses**. La publication envoie les réponses au Board dans l’URL.
Elle exclut ces quatre champs d’identité sauf si vous cochez la case pour les inclure.
Vérifiez le nom du projet et les textes libres avant de partager. Ils restent visibles.

## CLAUDE.md size / Taille de CLAUDE.md

The generator aims for 200 lines per `CLAUDE.md`, counting LF, CR and CRLF
as one line break each. It preserves consecutive blank lines in notes and moves
long multiline entries into an imported `user-content.md` next to `CLAUDE.md`
so relative links and imports keep their targets. Notes with inline section links
such as `[Posture](#posture)` stay in `CLAUDE.md`. Secondary rules move to separate files.
Core guardrails stay inline. If a file still exceeds 200 lines, the Studio shows its
path and line count and preserves the full text.

Le générateur vise 200 lignes par `CLAUDE.md`. Il compte chaque séparateur LF,
CR ou CRLF comme un seul saut de ligne. Il conserve les lignes vides consécutives
des notes et déplace les longues saisies multilignes dans le fichier importé
`user-content.md`, à côté de `CLAUDE.md`, pour préserver la cible des liens
et des imports relatifs. Les notes avec des liens de section comme
`[Posture](#posture)` restent dans `CLAUDE.md`. Les règles secondaires vont dans des fichiers séparés.
Les garde-fous essentiels restent dans `CLAUDE.md`.
Si un fichier dépasse encore 200 lignes, le Studio affiche son chemin et son nombre
de lignes et conserve tout le texte.

When updating, remove the old generated `.claude/rules/user-content.md` at each
level where the new archive omits it. Claude Code loads it even without an import.
Keep your personal rules.

Lors d’une mise à jour, supprimez l’ancien fichier généré `.claude/rules/user-content.md`
à chaque niveau où il est absent de la nouvelle archive. Claude Code le charge même
sans import. Conservez vos règles personnelles.

## Quality guarantees

- Sourced content: catalog entries carry a real source URL (official docs or the
  parsed repo), checked live by a weekly drift job.
- Tests check for known hard-coded identity values in the generated files.
- Schema conformant settings: the generated settings.json is validated against a Zod
  schema derived from the official schemastore schema.

## Architecture

```
src/
  types.ts            types + Zod schemas (Answers, settings.json)
  data/               typed knowledge base (profiles, rules, stacks, sectors,
                      marketplaces, MCP servers, skills, agents, tools, sources)
  generator/          pure functions Answers -> GeneratedFile[]
                      (buildConfig orchestrator + 200 line target, CLAUDE.md,
                      settings.json, hooks, INSTALL.md, INITIALIZE.md, README)
  lib/                client side ZIP, persistence, permalink, import manifest
  components/         React UI (wizard, catalog tabs, live preview)
```

The pipeline is a pure transform: `Answers -> GeneratedFile[]`. The build is static
(`base: "./"` in vite.config), so `dist/` can be served from any static host or
opened over `file://`. Generated configurations that select skills, agents or tools
also emit an `INITIALIZE.md` bootstrap file, deleted after first use.

## Development

```bash
npm install      # dependencies
npm run dev      # dev server (http://localhost:5173)
npm run build    # tsc strict + static build into dist/
npm test         # Vitest suite (generator + ZIP pipeline + lib)
npm run lint     # ESLint
npm run preview  # serve the production build
```

## Tests

- Vitest for the generator, the ZIP pipeline and the lib modules (persistence,
  permalink, manifest), including checks for hard-coded identity values and oversized files.
- Playwright for end to end browser flows: live generation, real ZIP download and
  re import, and a smoke pass over every section and tab.
- A weekly job (`npm run verify:catalogs`) checks catalog sources and counts against
  the live network.

The app language switches between French and English from the header.

## License

MIT. See [LICENSE](./LICENSE).

## About

Built and maintained by [Kevin Tomas](https://www.custom-digital-services.com/?utm_source=github&utm_medium=readme&utm_campaign=claude-config-studio), freelance Power Platform and Microsoft AI consultant (Custom Digital Services).
Try it online: [claude-config.custom-digital-services.fr](https://claude-config.custom-digital-services.fr?utm_source=github&utm_medium=readme&utm_campaign=claude-config-studio). More free tools: [www.custom-digital-services.com/outils](https://www.custom-digital-services.com/outils/?utm_source=github&utm_medium=readme&utm_campaign=claude-config-studio)

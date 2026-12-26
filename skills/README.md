# Bundled Design Studio skills

These skills ship inside the plugin package and are registered at runtime by
the host half through `ctx.skills.register(...)` in the global skill layer. Any
DSH session that mounts the standard skill and file tools — including
**Standard mode** — discovers them without manual installation. Creator mode is
not required for Design Studio work.

At runtime the registry reads each `SKILL.md` directly; this folder stays the
source of truth, and each skill's directory is its resource base (relative
links such as `../../docs/design-studio-handbook.md` resolve against it).

- `design-studio/` — build, edit, preview, style, snapshot, and review Design
  Studio mockups. See also `docs/design-studio-handbook.md`.

- `qalens-integration/` — help a consenting Android team evaluate or integrate
  the optional QaLens SDK and connect its workbench to Design Studio. This is
  not required for web mockups or other app targets. See
  `docs/QALENS_INTEGRATION.md`.

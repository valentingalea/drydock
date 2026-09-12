# External Game Project

Every Drydock command selects a game with:

```sh
--project shipping/drydock-project.json
```

The descriptor must live at that exact path inside the game repository. Its enclosing
directory establishes all other paths; the caller's working directory matters only
while resolving the initial `--project` argument.

## Repository shape

```text
game-repository/
├─ engine/                         optional external engine gitlink
├─ drydock/                        pinned Drydock gitlink
├─ game/                           game-owned source, assets, tests, docs, tools
├─ shipping/
│  ├─ drydock-project.json
│  ├─ integrations/drydock/
│  ├─ releases/
│  └─ channels/
├─ artifacts/                      ignored generated output
├─ .gitmodules
├─ .gitignore
├─ AGENTS.md
├─ package.json
└─ README.md
```

Keep the root shallow. Put substantive game content under `game/`, declarations under
`shipping/`, and all transient build/package/smoke output under `artifacts/`.

## Descriptor

Start from [`../templates/project/shipping/drydock-project.json`](../templates/project/shipping/drydock-project.json).
The main fields are:

- `schemaVersion`: descriptor JSON schema;
- `drydockContract`: composition/CLI semantics required by the project;
- `product`: stable ID, display name, executable name, and application ID; the display
  name may contain spaces but not path separators or dot-directory names;
- `host`: required host protocol and capabilities;
- `components`: project-owned directories and exact gitlinks;
- `runtime`: entrypoint, ordered source-to-runtime mappings, and an optional `pack` stage;
- `artifacts.root`: always `artifacts`.

Component paths and mapping paths are portable repository-relative paths: they may not
use drive qualifiers, Windows-reserved filenames, forbidden filename characters, or
segments ending in dots or spaces, and may not escape their owners. Source restrictions
apply to the complete component-root-plus-source path, so
nested component roots cannot reintroduce project tests, docs, secrets, Git metadata,
or artifacts. Any component below root `shipping/` may select only an explicit file
below `shipping/integrations/`; a shipping overlay must also set `overlay: true`.
Validation requires the final overlaid entrypoint to exist as a file. Drydock reserves
its host-runtime paths, generated metadata, and channel-private root paths:
`.drydock-channel`, `.git/`, `drydock-artifact.json`, `package.json`, and `shipping/`.
Custom web entrypoints also leave root `index.html` available for Drydock's relative
redirect document.

## Pack stage

`runtime.pack` is optional and names one project-owned script:

```json
"pack": { "component": "game", "source": "tools/pack/pack.mjs" }
```

A build adapter that supports it runs the script **after staging the composed runtime and before checksumming
it**, so the manifest describes the bytes the project actually ships rather than the bytes composition wrote.
Use it for whole-tree transforms a project owns and Drydock should know nothing about — bundling, minification,
dropping sources the bundle made unreachable.

The script is an ES module whose default export receives `{ entrypoint, outDir, profile }` and may rewrite,
add and delete files below `outDir`. It is project code with the build's privileges: Drydock validates and
pins it — same path rules as a runtime source, tracked by its component revision under release verification,
and recorded in the artifact as `extensions.drydock.pack` with its SHA-256 — but does not sandbox it.

`web-static` implements the stage and accepts `--no-pack`, which skips it so a fault can be reproduced against
readable sources. A `--no-pack` artifact is composed, not packed; do not publish one as the packed release.

## Revision profiles

`iterate web` uses development verification so local edits appear immediately. Build
commands default to release verification:

- the game commit is clean and reachable from `origin`;
- each `gitlink` is initialized, clean, and at its recorded pin;
- every file selected by a runtime mapping — and the `runtime.pack` script, when one is
  declared — is tracked by its recorded component revision, even when a repository ignore
  rule would otherwise hide it;
- each required commit is reachable from its component origin;
- `drydock/` is the exact clean gitlink used to run the command.

Use `--profile development` only for local diagnostics. Its artifacts are marked
non-releasable and cannot be packaged or published.

## Policy and operations

Commit stable channel policy beneath `shipping/channels/`, including a distinct
lowercase `deploymentId` for each public channel. Do not commit host filesystem roots,
account names, private hostnames, credentials, or local checkout paths. Supply those
when running the publisher or through an explicit environment variable.

import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

export class PackError extends Error {
  constructor(message) {
    super(message);
    this.name = "PackError";
  }
}

function within(root, candidate) {
  const rel = relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/**
 * Run the project's declared pack stage over a staged runtime tree.
 *
 * The stage owns the bytes between staging and checksumming: composition has already applied every entry and
 * overlay, and nothing has been hashed yet, so whatever the stage leaves behind is what the artifact describes.
 * The script is project-owned code running with the build's privileges — Drydock pins and records it, and does
 * not sandbox it.
 */
export async function runPackStage({
  outDir,
  composition,
  declaration,
  profile,
  verified
}) {
  const component = verified.components[declaration.component];
  if (!component) {
    throw new PackError(`pack stage references unknown component: ${declaration.component}`);
  }

  const requested = resolve(component.root, declaration.source);
  if (!within(component.root, requested)) {
    throw new PackError(`pack stage source escapes its component: ${declaration.source}`);
  }

  let canonical;
  try {
    canonical = await realpath(requested);
  } catch {
    throw new PackError(`pack stage source is missing: ${declaration.component}/${declaration.source}`);
  }
  if (!within(await realpath(component.root), canonical)) {
    throw new PackError(`pack stage source escapes its component: ${declaration.source}`);
  }

  const source = await readFile(canonical);
  const digest = createHash("sha256").update(source).digest("hex");

  let module;
  try {
    module = await import(pathToFileURL(canonical).href);
  } catch (error) {
    throw new PackError(`pack stage failed to load: ${error.message}`);
  }
  if (typeof module.default !== "function") {
    throw new PackError("pack stage must export a default function");
  }

  await module.default(Object.freeze({
    entrypoint: composition.entrypoint,
    outDir,
    profile
  }));

  return Object.freeze({
    algorithm: "sha256",
    source: `${component.path.split(sep).join("/")}/${declaration.source}`,
    value: digest
  });
}

/**
 * The Agent_Manifest this agent runs under, read once per process.
 *
 * A deployment names the manifest's Parameter Store parameter in
 * AGENTIFY_MANIFEST_PARAMETER, and that is the one to read: the agentify.yaml
 * baked into the image is the scaffolded one, which cannot carry the prompts or
 * the model a Member chose. With no parameter named, the local file is read,
 * which is what running the image directly does.
 *
 * A parameter that is named but cannot be read is fatal rather than a fall back
 * to the file: falling back would run the agent with no prompts and a default
 * model while it reported healthy.
 */
import { readFile } from "node:fs/promises";

import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { parse } from "yaml";

export interface AgentManifest {
  readonly model: { readonly provider: string; readonly modelId: string };
  readonly prompts: Readonly<Record<string, unknown>>;
}

let loaded: Promise<AgentManifest> | undefined;

async function read(): Promise<AgentManifest> {
  const parameter = (process.env.AGENTIFY_MANIFEST_PARAMETER ?? "").trim();
  let document: string;
  if (parameter === "") {
    document = await readFile(process.env.AGENTIFY_MANIFEST ?? "/app/agentify.yaml", "utf8");
  } else {
    const ssm = new SSMClient({ region: process.env.AWS_REGION });
    const answer = await ssm.send(new GetParameterCommand({ Name: parameter }));
    document = answer.Parameter?.Value ?? "";
    if (document === "") throw new Error("the manifest parameter " + parameter + " is empty");
  }
  const manifest = parse(document) as AgentManifest;
  if (typeof manifest?.model?.modelId !== "string" || manifest.model.modelId === "") {
    throw new Error("the manifest names no model.modelId");
  }
  return manifest;
}

/** The manifest, read on first use and shared by every later caller. */
export function agentManifest(): Promise<AgentManifest> {
  loaded ??= read();
  return loaded;
}

/** One prompt slot's text, or the empty string when the slot is unset. */
export function promptText(manifest: AgentManifest, slot: string): string {
  const value = manifest.prompts?.[slot];
  return typeof value === "string" ? value.trim() : "";
}

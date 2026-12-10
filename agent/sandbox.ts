/**
 * The agent's sandbox: just-bash, an in-process shell over a virtual filesystem.
 *
 * Selected explicitly because AgentCore has no Docker daemon, and a production
 * eve build never falls back on its own: left to the default, every session would
 * fail when it opened its sandbox. just-bash runs no native processes, so there is
 * no python, git, or npm inside it, and it provides no network isolation.
 */
import { defineSandbox } from "eve/sandbox";
import { JustBashSandbox } from "eve/sandbox/just-bash";

export const environment = JustBashSandbox.environment({ autoInstall: false });
export default defineSandbox(() => environment.open());

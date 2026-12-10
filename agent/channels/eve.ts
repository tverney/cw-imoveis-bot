/**
 * eve's session API (/eve/v1/*), open only to a local `eve dev` server, where it lets evals stub tools.
 *
 * In production every request is rejected with 401: the bot is reached through AgentCore's /invocations.
 */
import { localDev } from "eve/channels/auth";
import { eveChannel } from "eve/channels/eve";

const authenticate = localDev();

export default eveChannel({
  auth: async (request) => {
    const caller = await authenticate(request);
    return caller ? { ...caller, allowToolStubs: true } : null;
  },
});

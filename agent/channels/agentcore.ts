/**
 * AgentCore's HTTP contract over eve: POST /invocations runs one turn and
 * answers it in the shape the Agentify console reads; GET /ping reports health.
 *
 * A completed turn answers 200 with { output, model, durationMs }: the turn's
 * text, the Bedrock model the manifest binds, and the handler's wall-clock time
 * in whole milliseconds. Any other ending answers { error, detail }: 504 when
 * the turn runs out of time, and 502 when it fails, is cancelled, or waits for
 * a person's input. A request with no prompt answers 400.
 *
 * AgentCore is request/response and eve is durable and streaming, so the prompt
 * is sent and the session's event stream is followed until the turn ends. The
 * stream is read from its current tail, so a later turn in the same session
 * returns its own reply rather than the conversation so far.
 *
 * The manifest is read only inside POST /invocations, after the turn, so /ping
 * answers without it. A manifest that cannot be read reports model as null
 * rather than failing a turn that already succeeded.
 *
 * AgentCore's runtime session id is the channel address, so one AgentCore
 * session is one eve session. Its state lives on this container's disk and
 * lasts as long as AgentCore keeps the session here.
 */
import { defineChannel, GET, POST } from "eve/channels";

import { agentManifest } from "../lib/manifest.js";

const TURN_TIMEOUT_MS = 120 * 1000;
const SESSION_HEADER = "x-amzn-bedrock-agentcore-runtime-session-id";

type StreamEvent = { readonly type: string; readonly data: Record<string, unknown> };
type Outcome = "completed" | "timeout" | "failed" | "cancelled" | "waiting";

/** How each ending other than "completed" is answered. */
const FAILURES: Record<Exclude<Outcome, "completed">, { readonly status: number; readonly error: string }> = {
  timeout: { status: 504, error: "turn timed out" },
  failed: { status: 502, error: "turn failed" },
  cancelled: { status: 502, error: "turn cancelled" },
  waiting: { status: 502, error: "turn is waiting for input" },
};

export default defineChannel({
  routes: [
    GET("/ping", async () => Response.json({ status: "Healthy" })),

    POST("/invocations", async (request, { from, resolveSession }) => {
      const startedAt = performance.now();
      const body = (await request.json().catch(() => ({}))) as { prompt?: unknown };
      const prompt = typeof body.prompt === "string" ? body.prompt : "";
      if (prompt.trim() === "") {
        return Response.json({ error: "prompt is required" }, { status: 400 });
      }

      const address = request.headers.get(SESSION_HEADER) ?? crypto.randomUUID();
      // `resolveSession` answers undefined, not null, for an address no session owns yet.
      const existing = await resolveSession(address);
      const startIndex = existing == null ? 0 : await existing.getStreamTailIndex();

      // A channel-bound send resolves to the Session that owns the address.
      const session = await from(address).send(prompt, { auth: null });
      const signal = AbortSignal.timeout(TURN_TIMEOUT_MS);
      const stream = await session.getEventStream({ startIndex, follow: true, signal });

      const replies: string[] = [];
      let outcome: Outcome = "timeout";
      let failure = "";
      try {
        for await (const event of stream as unknown as AsyncIterable<StreamEvent>) {
          // eve's MessageCompletedStreamEvent carries the step's text as data.message.
          if (event.type === "message.completed" && typeof event.data.message === "string") {
            replies.push(event.data.message);
          } else if (event.type === "turn.completed") {
            outcome = "completed";
            break;
          } else if (event.type === "turn.failed") {
            outcome = "failed";
            // TurnFailedStreamEvent names a code and a message; both help an operator.
            failure = [event.data.code, event.data.message]
              .filter((part) => typeof part === "string" && part !== "")
              .join(": ");
            break;
          } else if (event.type === "turn.cancelled") {
            outcome = "cancelled";
            break;
          } else if (event.type === "turn.waiting" && event.data.on === "input") {
            // A tool asked a person for approval or an answer; AgentCore has no way to
            // carry that back, so the turn is reported as needing input.
            outcome = "waiting";
            break;
          }
        }
      } catch (error) {
        if (!signal.aborted) throw error;
      }

      const durationMs = Math.round(performance.now() - startedAt);

      if (outcome !== "completed") {
        const { status, error } = FAILURES[outcome];
        const detail = "outcome " + outcome + ", eve session " + session.id;
        return Response.json(
          { error, detail: failure === "" ? detail : detail + ": " + failure },
          { status },
        );
      }

      // Read only here, never at load or in /ping, and a manifest that cannot be read
      // must not fail a turn that succeeded.
      const model = await agentManifest().then(
        (manifest) => manifest.model.modelId,
        () => null,
      );
      return Response.json({ output: replies.join("\n").trim(), model, durationMs });
    }),
  ],
});

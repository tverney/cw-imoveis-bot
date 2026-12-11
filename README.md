# cw-bot

An eve agent scaffolded by Agentify, deployed to Amazon Bedrock AgentCore.

## Layout

- `agent/instructions.md` and `agent/instructions/manifest.ts` — the base
  instructions, then the prompts you write in Agentify, read from
  `agentify.yaml` at the start of each session.
- `agent/agent.ts` — the model: the Bedrock model your Model_Binding names.
- `agent/channels/agentcore.ts` — AgentCore's `/invocations` and `/ping`.
- `agent/channels/eve.ts` — eve's session API (`/eve/v1/*`), used by evals. It
  accepts only a local `eve dev` server and answers 401 in production.
- `agent/sandbox.ts` — the just-bash sandbox.
- `agent/tools/` — add tools here; each file is one tool. eve's default tools
  (bash, files, web fetch) are off, so these are the only ones the model has:
  - `search_properties` — filters the live inventory from `cwimob.com.br/index.json`.
  - `get_property` — one property with its description, from `index.json` when it
    carries `descricao`/`mobilia`, otherwise from the property page.
  - `register_lead` — posts the customer's contact to the site's Netlify forms
    (`marque-visita` or `contato`), so leads land where the site's own do.
- `agent/instructions/agency.md` — the agency's facts and the bot's rules.
- `agent/instructions/now.ts` — adds the date, time and opening status
  (Brasília time, `agent/lib/clock.ts`) as a user message at each turn, so the
  cached system prompt stays unchanged.
- `agent/lib/site.ts` — inventory fetch, 10-minute cache and normalization.
  `CW_SITE_URL` points it at another origin for testing.

## Models

Bedrock only. The agent signs with its execution role, so no API key is stored
anywhere. The role is granted exactly the bound model.

## Sessions

One AgentCore runtime session is one eve session. eve keeps session state on
the container's disk, so a conversation lasts as long as AgentCore keeps the
session on this container. Nothing persists across containers.

A session stops once its uncached input tokens reach `SESSION_INPUT_TOKEN_LIMIT`
(default 300000, about US$0.30 on Claude Haiku 4.5). The bot is public and
nobody can approve more, so the turn fails instead of pausing. To change the
cap, set it under `environment:` in `agentify.yaml`:

    environment:
      SESSION_INPUT_TOKEN_LIMIT: "500000"

A value that is not a positive whole number falls back to the default.

## Sandbox

just-bash: a shell over a virtual filesystem, with no native processes and no
network isolation. There is no python, git, or npm inside it.

## Running locally

    docker build -t cw-bot .
    docker run --rm -p 127.0.0.1:8080:8080 -e AWS_REGION=us-east-2 cw-bot
    curl -s localhost:8080/invocations -d '{"prompt":"Hello"}'

## Evals

    npm run eval              # every eval, against a local eve dev server
    npm run eval -- leads     # only evals/leads/

Needs Node 24 and AWS credentials that can call the bound Bedrock model. The
evals stub every tool with `evals/fixtures.ts`, and point `CW_SITE_URL` at a
dead origin, so a run never reads the live site or sends a lead.

Deployments go through Agentify, which builds the image and deploys it into
your AWS account.

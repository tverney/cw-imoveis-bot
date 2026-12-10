# cw-bot

An eve agent scaffolded by Agentify, deployed to Amazon Bedrock AgentCore.

## Layout

- `agent/instructions.md` and `agent/instructions/manifest.ts` — the base
  instructions, then the prompts you write in Agentify, read from
  `agentify.yaml` at the start of each session.
- `agent/agent.ts` — the model: the Bedrock model your Model_Binding names.
- `agent/channels/agentcore.ts` — AgentCore's `/invocations` and `/ping`.
- `agent/sandbox.ts` — the just-bash sandbox.
- `agent/tools/` — add tools here; each file is one tool.

## Models

Bedrock only. The agent signs with its execution role, so no API key is stored
anywhere. The role is granted exactly the bound model.

## Sessions

One AgentCore runtime session is one eve session. eve keeps session state on
the container's disk, so a conversation lasts as long as AgentCore keeps the
session on this container. Nothing persists across containers.

## Sandbox

just-bash: a shell over a virtual filesystem, with no native processes and no
network isolation. There is no python, git, or npm inside it.

## Running locally

    docker build -t cw-bot .
    docker run --rm -p 8080:8080 -e AWS_REGION=us-east-2 cw-bot
    curl -s localhost:8080/invocations -d '{"prompt":"Hello"}'

Deployments go through Agentify, which builds the image and deploys it into
your AWS account.

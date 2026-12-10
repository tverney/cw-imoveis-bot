# Container definition for the eve agent cw-bot.
#
# eve requires Node 24, and its build compiles the agent directory into a Nitro
# server under .output/. The build runs here, where there is no Docker daemon;
# that is safe only because agent/sandbox.ts selects just-bash explicitly.
FROM public.ecr.aws/docker/library/node:24-bookworm-slim

ENV NODE_ENV=production \
    AGENTIFY_MANIFEST=/app/agentify.yaml \
    PORT=8080

WORKDIR /app

# Every direct dependency is pinned in package.json, so a rebuild resolves the
# same packages; transitive dependencies resolve as npm resolves them.
# The optional npmrc secret points npm at a package mirror when the build
# supplies one; without it npm installs from the public registry.
COPY package.json ./package.json
RUN --mount=type=secret,id=npmrc,target=/run/secrets/npmrc,required=false \
    NPM_CONFIG_USERCONFIG=/run/secrets/npmrc npm install --omit=dev --no-audit --no-fund

COPY agentify.yaml ./agentify.yaml
COPY agent ./agent
RUN ./node_modules/.bin/eve build

# The agent runs unprivileged and the image carries no credential material. eve
# writes durable session state under .eve/, so the app directory is the agent's.
RUN useradd --create-home --uid 10001 --shell /usr/sbin/nologin agent \
    && chown -R 10001:10001 /app
USER 10001

EXPOSE 8080

CMD ["./node_modules/.bin/eve", "start", "--host", "0.0.0.0", "--port", "8080"]

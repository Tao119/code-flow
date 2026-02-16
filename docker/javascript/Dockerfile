FROM node:20-slim

RUN useradd -m -u 1000 runner

# Install Babel dependencies
RUN npm install -g @babel/core @babel/parser @babel/traverse @babel/generator @babel/types @babel/preset-typescript

COPY packages/tracers/javascript/tracer.mjs /tracer/tracer.mjs
RUN chmod -R 555 /tracer

USER runner
WORKDIR /code

ENTRYPOINT ["node", "/tracer/tracer.mjs"]

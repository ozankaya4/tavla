FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends gnubg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY public public
COPY *.js ./
COPY test test
USER node
ENV HOST=0.0.0.0
CMD ["node","server.js"]

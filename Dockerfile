# Use Node.js 22 LTS
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files for workspace installation
COPY package.json package-lock.json ./
COPY artifacts/api-server/package.json ./artifacts/api-server/
COPY artifacts/th-ai-news/package.json ./artifacts/th-ai-news/
COPY lib/article-presentation/package.json ./lib/article-presentation/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/db/package.json ./lib/db/
COPY lib/api-client-react/package.json ./lib/api-client-react/
# Install all dependencies
RUN npm ci

# Copy the rest of the source code
COPY . .

# Build the backend and the React frontend used by the production server fallback
RUN npm run build --workspace=@workspace/api-server \
  && npm run build --workspace=@workspace/th-ai-news

# Production runner stage
FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./
COPY artifacts/api-server/package.json ./artifacts/api-server/
COPY artifacts/th-ai-news/package.json ./artifacts/th-ai-news/
COPY lib/article-presentation/package.json ./lib/article-presentation/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/db/package.json ./lib/db/
COPY lib/api-client-react/package.json ./lib/api-client-react/

# Install only production dependencies
RUN npm ci --omit=dev

# Copy the bundled output from the builder stage
COPY --from=builder /app/artifacts/api-server/dist ./artifacts/api-server/dist
COPY --from=builder /app/artifacts/th-ai-news/dist/public ./artifacts/th-ai-news/dist/public
EXPOSE 8080

ENV NODE_ENV=production
ENV PORT=8080

# Run the bundled application
CMD ["node", "--enable-source-maps", "./artifacts/api-server/dist/index.mjs"]

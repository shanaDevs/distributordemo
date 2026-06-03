# Stage 1: Dependencies
FROM node:20 AS deps
WORKDIR /app

# Install build dependencies for native modules (lightningcss)
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Copy package files
COPY package.json package-lock.json* ./
RUN npm ci

# Stage 2: Builder
FROM node:20 AS builder
WORKDIR /app

# Accept build-time environment variables (optional)
# These can be overridden using --build-arg during docker build
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_ACCESS_TOKEN_EXPIRY_SECONDS
ARG NEXT_PUBLIC_REFRESH_TOKEN_EXPIRY_SECONDS
ARG NEXT_PUBLIC_CURRENCY_SYMBOL
ARG NEXT_PUBLIC_CURRENCY_CODE
ARG NEXT_PUBLIC_DEFAULT_PAGE_SIZE

# Set as ENV with default values
ENV NEXT_PUBLIC_API_URL=https://piliyandala-lanwa-salesforce-backend.server.dartcodes.com/api
ENV NEXT_PUBLIC_ACCESS_TOKEN_EXPIRY_SECONDS=21600
ENV NEXT_PUBLIC_REFRESH_TOKEN_EXPIRY_SECONDS=604800
ENV NEXT_PUBLIC_CURRENCY_SYMBOL=Rs.
ENV NEXT_PUBLIC_CURRENCY_CODE=LKR
ENV NEXT_PUBLIC_DEFAULT_PAGE_SIZE=20

# Install build dependencies for native modules
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Copy package files first
COPY package.json package-lock.json* ./

# Fix for npm bug with optional dependencies (https://github.com/npm/cli/issues/4828)
# Remove node_modules and package-lock.json, then reinstall to ensure optional dependencies install correctly
RUN rm -rf node_modules package-lock.json

# Install dependencies - this ensures optional dependencies for @tailwindcss/oxide and lightningcss are installed
# Use --include=optional to ensure optional dependencies are installed
RUN npm install --include=optional --legacy-peer-deps

# Copy source code
COPY . .

# Create .env.production file for Next.js to read during build
# Use ARG values if provided, otherwise use ENV defaults
RUN API_URL="${NEXT_PUBLIC_API_URL:-https://piliyandala-lanwa-salesforce-backend.server.dartcodes.com/api}" && \
    ACCESS_EXPIRY="${NEXT_PUBLIC_ACCESS_TOKEN_EXPIRY_SECONDS:-21600}" && \
    REFRESH_EXPIRY="${NEXT_PUBLIC_REFRESH_TOKEN_EXPIRY_SECONDS:-604800}" && \
    echo "NEXT_PUBLIC_API_URL=$API_URL" > .env.production && \
    echo "NEXT_PUBLIC_ACCESS_TOKEN_EXPIRY_SECONDS=$ACCESS_EXPIRY" >> .env.production && \
    echo "NEXT_PUBLIC_REFRESH_TOKEN_EXPIRY_SECONDS=$REFRESH_EXPIRY" >> .env.production && \
    echo "NEXT_PUBLIC_CURRENCY_SYMBOL=${NEXT_PUBLIC_CURRENCY_SYMBOL:-Rs.}" >> .env.production && \
    echo "NEXT_PUBLIC_CURRENCY_CODE=${NEXT_PUBLIC_CURRENCY_CODE:-LKR}" >> .env.production && \
    echo "NEXT_PUBLIC_DEFAULT_PAGE_SIZE=${NEXT_PUBLIC_DEFAULT_PAGE_SIZE:-20}" >> .env.production && \
    echo "Created .env.production with:" && \
    cat .env.production && \
    echo "ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL"

# Build the Next.js application
# The ENV variables set above will be available to Next.js during build
RUN npm run build

# Stage 3: Runner
FROM node:20-slim AS runner
WORKDIR /app

ENV NODE_ENV production

RUN groupadd --gid 1001 nodejs
RUN useradd --uid 1001 --gid nodejs --no-create-home --system nextjs

# Monorepo standalone: server.js lives under standalone/client/, not standalone/
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./client/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./client/public

USER nextjs

WORKDIR /app/client

EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

CMD ["node", "server.js"]

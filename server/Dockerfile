# Build Stage
FROM node:18-alpine as build
WORKDIR /usr/src/app

# Copy package manifest (no package-lock.json in server/ — workspace lock is at repo root)
COPY package.json ./

# Install production dependencies (npm ci requires package-lock.json)
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

# Production Stage
FROM node:18-alpine

# Build argument for server port (can be overridden at build time)
ARG SERVER_PORT=3000

WORKDIR /usr/src/app

# Install Chromium and dependencies for jsreport PDF (chrome-pdf recipe)
# Puppeteer will use this instead of downloading its own Chrome
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont

# Tell Puppeteer to skip downloading Chrome (we use system Chromium)
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV CHROME_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Install su-exec for switching users in entrypoint script
RUN apk add --no-cache su-exec

# Copy dependencies from build stage
COPY --from=build --chown=nodejs:nodejs /usr/src/app/node_modules ./node_modules

# Copy application files
COPY --chown=nodejs:nodejs . .

# Copy entrypoint script (owned by root so it can fix permissions)
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Create uploads directory (will be overridden by volume, but ensures structure exists)
RUN mkdir -p /usr/src/app/uploads && \
    chown -R nodejs:nodejs /usr/src/app/uploads

# Set entrypoint (will switch to nodejs user)
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]

# Note: We don't set USER here since entrypoint will handle user switching

# Set PORT environment variable (can be overridden at runtime)
ENV PORT=${SERVER_PORT}

# Expose port (metadata only - actual port binding happens at runtime)
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:${SERVER_PORT}/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start the application (entrypoint will switch to nodejs user before running this)
CMD ["node", "server.js"]
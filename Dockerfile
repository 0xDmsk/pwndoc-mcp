# Stage 1: Builder
FROM node:20-alpine AS builder

WORKDIR /app

# 1. Copy package files
COPY package.json package-lock.json* ./

# 2. Install ALL dependencies (including dev dependencies like 'typescript'/'tsc') 
#    The build process needs 'tsc' to run 'npm run build'
RUN npm install

# 3. Copy source code and config
COPY tsconfig.json ./
COPY src/ ./src/

# 4. Build TypeScript
RUN npm run build

# ---

# Stage 2: Production Runtime
# Use a minimal image for the final product
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Copy only the necessary files from the builder stage
# 1. Copy package files 
COPY --from=builder /app/package.json ./

# 2. Re-install only PRODUCTION dependencies
RUN npm install --omit=dev

# 3. Copy built code
COPY --from=builder /app/dist ./dist

# Define environment variables (use ARG if you want to pass PWNDOC_TOKEN during build, but ENV is fine for runtime)
# The Linter warning about PWNDOC_TOKEN is valid for security, but necessary for the container.
# It's recommended to pass sensitive data via --secret or runtime environment variables in production.
ENV PWNDOC_URL="https://host.docker.internal:8443"
ENV PWNDOC_TOKEN="" 

EXPOSE 3000

# Run the MCP server
CMD ["node", "dist/index.js"]
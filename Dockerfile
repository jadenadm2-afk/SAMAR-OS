# Stage 1: Build React PWA frontend
FROM node:20-slim AS frontend-build
WORKDIR /app
COPY package.json ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
RUN npm install -w frontend
COPY frontend ./frontend
RUN npm run build -w frontend

# Stage 2: Production runtime (Express API + serves built PWA)
FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
ENV SERVE_FRONTEND=true

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci -w backend --omit=dev --ignore-scripts && npm install sequelize-cli --no-save --ignore-scripts

COPY backend ./backend
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

WORKDIR /app/backend
EXPOSE 4000
CMD ["sh", "-c", "npx sequelize-cli db:migrate && node src/server.js"]

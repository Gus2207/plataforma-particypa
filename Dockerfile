FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY frontend ./frontend
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node backend ./backend
COPY --chown=node:node --from=build /app/frontend/dist ./frontend/dist
USER node
EXPOSE 3000
CMD ["npm", "start"]

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev
COPY src ./src
COPY certs ./certs
RUN mkdir -p /data/uploads && chown -R node:node /data /app
ENV UPLOAD_DIR=/data/uploads
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:5000/api/health || exit 1
CMD ["node","src/index.js"]

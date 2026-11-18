# Bitàcola per al servidor del centre. Es construeix des del docker-compose.yml.
# L'app arrenca sense res a dins de secrets: totes les variables venen del .env
# del servidor i el compte de servei de Vertex es munta com a fitxer.

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# Es copia tot node_modules: pdfkit, exceljs i docx llegeixen fitxers propis en execució.
COPY --from=build --chown=node:node /app/package.json /app/package-lock.json /app/next.config.ts ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/db ./db
COPY --from=build --chown=node:node /app/scripts ./scripts
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/salut').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Primer les migracions (idempotents, amb bloqueig) i després l'app.
CMD ["sh", "-c", "node db/migra.mjs && exec node_modules/.bin/next start -p ${PORT}"]

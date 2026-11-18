# Caddy amb el mòdul de DNS de Cloudflare, només per a CADDY_TLS=cloudflare
# (certificat de Let's Encrypt per a un domini que no és accessible des d'internet).
FROM caddy:2-builder AS builder
RUN xcaddy build --with github.com/caddy-dns/cloudflare

FROM caddy:2-alpine
COPY --from=builder /usr/bin/caddy /usr/bin/caddy

FROM alpine:3.25 AS repo_binaries

WORKDIR /app

RUN apk add --no-cache curl

RUN curl -fL -o SandalBotV2-linux-x86-64 "https://github.com/AlekGayko/SandalBotV2/releases/latest/download/SandalBotV2-linux-x86-64"
RUN curl -fL -o SandalBotV2-windows-x86-64.exe "https://github.com/AlekGayko/SandalBotV2/releases/latest/download/SandalBotV2-windows-x86-64.exe"

FROM node:26-slim AS server

RUN apt update && apt install -y curl
RUN curl -L https://github.com/vi/websocat/releases/latest/download/websocat.x86_64-unknown-linux-musl -o websocat \
    && chmod +x websocat \
    && mv websocat /usr/local/bin/

COPY --from=repo_binaries --chmod=755 /app/SandalBotV2-linux-x86-64 /engines/engine

WORKDIR /server

COPY server/package*.json ./

EXPOSE 80

RUN npm ci

COPY server/ .

RUN npx tsc

CMD ["npm", "start"]

FROM node:26.14.0-alpine3.25 AS static_build

COPY client/package*.json .

RUN npm ci

COPY client/. .

RUN npm run build

FROM nginx:alpine3.24 AS nginx

COPY --from=static_build /dist /usr/share/nginx/html

COPY --from=repo_binaries /app/SandalBotV2-linux-x86-64 /usr/share/nginx/html/
COPY --from=repo_binaries /app/SandalBotV2-windows-x86-64.exe /usr/share/nginx/html/

EXPOSE 80 443

COPY nginx/nginx.conf /etc/nginx/templates/default.conf.template

CMD ["nginx", "-g", "daemon off;"]

FROM nginx:alpine3.24 AS nginx_dev

RUN apk add --no-cache openssl

RUN mkdir -p etc/ssl && \
    openssl req -x509 -newkey rsa:4096 \
        -keyout etc/ssl/sandalbot_app.key \
        -out etc/ssl/sandalbot_app_chain.crt \
        -sha256 \
        -days 365 \
        -nodes \
        -subj "/CN=localhost"

COPY --from=static_build /dist /usr/share/nginx/html

COPY --from=repo_binaries /app/SandalBotV2-linux-x86-64 /usr/share/nginx/html/
COPY --from=repo_binaries /app/SandalBotV2-windows-x86-64.exe /usr/share/nginx/html/

EXPOSE 80 443

COPY nginx/nginx.conf /etc/nginx/templates/default.conf.template

CMD ["nginx", "-g", "daemon off;"]

FROM node:26-slim AS server_tests

COPY --from=repo_binaries --chmod=755 /app/SandalBotV2-linux-x86-64 /engines/engine

WORKDIR /app

COPY server/package*.json ./

RUN npm ci

COPY server/ .

CMD ["npx", "playwright", "test"]
FROM alpine/git:v2.56.1 AS engine_build

WORKDIR /git

RUN apk update \
    && apk add --no-cache cmake make g++ \
    && apk add --no-cache git

ARG GIT_COMMIT=6e43b965ba1be21d5e66d6e21cda2100d8e2ab7e

RUN echo "Building commit: $GIT_COMMIT" \
    && git clone https://github.com/AlekGayko/SandalBotV2.git

RUN cd SandalBotV2 && \
    cmake -S . -B build -DBUILD_TESTING=OFF -DBUILD_BENCHMARKS=OFF -DCMAKE_BUILD_TYPE=Release \
    && cmake --build build

FROM alpine/git:v2.56.1 AS stockfish_build

WORKDIR /git

RUN apk update \
    && apk add --no-cache make g++ \
    && apk add --no-cache git

RUN echo "Building commit: $GIT_COMMIT" \
    && git clone https://github.com/official-stockfish/Stockfish.git

RUN cd Stockfish/src && make build

FROM node:26.14.0-alpine3.25 AS server

COPY --from=engine_build /git/SandalBotV2/build/src/SandalBotV2 /engines/engine
COPY --from=stockfish_build /git/Stockfish/src/stockfish /engines/engine

RUN apk update && apk add websocat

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

COPY --from=static_build /build /usr/share/nginx/html
COPY --from=engine_build /git/SandalBotV2/build/src/SandalBotV2 /usr/share/nginx/html/engine

EXPOSE 80 443

COPY nginx/nginx.conf /etc/nginx/templates/default.conf.template

CMD ["nginx", "-g", "daemon off;"]

FROM node:26.14.0-alpine3.25 AS server_tests

COPY --from=engine_build /git/SandalBotV2/build/src/SandalBotV2 /engines/engine
COPY --from=stockfish_build /git/Stockfish/src/stockfish /engines/engine

WORKDIR /app

COPY server/package*.json ./

RUN npm ci

COPY server/ .

CMD ["npx", "playwright", "test"]

FROM node:26.14.0-alpine3.25 AS frontend_dev

WORKDIR /app

COPY client/package*.json ./

EXPOSE 3000

RUN npm ci

COPY . .

CMD ["sh", "-c", "npm ci && exec npm start"]
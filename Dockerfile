FROM alpine/git:sha256:af4922c521d27bb75cb34e3c88c763134fec1d454a8e1f857a17558f5ea52fb1 AS engine_build
ARG GIT_COMMIT=latest

RUN apk update \
    && apk add --no-cache cmake make g++ \
    && apk add --no-cache git

RUN echo "Building commit: $GIT_COMMIT" \
    && git clone https://github.com/AlekGayko/SandalBotV2.git \
    && cd SandalBotV2

RUN git clone https://github.com/AlekGayko/SandalBotV2.git

RUN cmake -S . -B build -DBUILD_TESTING=OFF -DBUILD_BENCHMARKS=OFF -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_RUNTIME_OUTPUT_DIRECTORY_RELEASE=/release \
    && cmake --build build

FROM node:26.14.0-alpine3.25 AS server

COPY --from=engine_build /SandalBotV2/release/SandalBotV2 /engines/engine

RUN apk add curl

WORKDIR /server

COPY package*.json ./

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
COPY --from=engine_build /SandalBotV2/release/SandalBotV2 /usr/share/nginx/html/engine

EXPOSE 80 443

COPY nginx/nginx.conf /etc/nginx/templates/default.conf.template

CMD ["nginx", "-g", "daemon off;"]

FROM node:26.14.0-alpine3.25 AS server_tests

COPY --from=engine_build /SandalBotV2/release/SandalBotV2 /engines/engine

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY server/ .

CMD ["npx", "playwright", "test"]
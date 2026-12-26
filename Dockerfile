FROM alpine/git:v2.56.1 AS engine_build

WORKDIR /git

RUN apk update \
    && apk add --no-cache cmake make g++ mingw-w64-gcc \
    && apk add --no-cache git

ARG GIT_COMMIT=8c2b20423ff57669ce734612a18d6179098ab740

RUN echo "Building commit: $GIT_COMMIT" \
    && git clone https://github.com/AlekGayko/SandalBotV2.git \
    && cd SandalBotV2 && git checkout --detach "$GIT_COMMIT"

RUN cd SandalBotV2 && \
    cmake -S . -B build -DBUILD_TESTING=OFF -DBUILD_BENCHMARKS=OFF -DCMAKE_BUILD_TYPE=Release \
    && cmake --build build

COPY nginx/toolchain-mingw64.cmake ./SandalBotV2

RUN printf "\ntarget_link_options(SandalBotV2 PRIVATE -static)\n" >> SandalBotV2/CMakeLists.txt
RUN cd SandalBotV2 && \
    cmake -S . -B win64 -DBUILD_TESTING=OFF -DBUILD_BENCHMARKS=OFF -DCMAKE_BUILD_TYPE=Release \
                        -DCMAKE_TOOLCHAIN_FILE=toolchain-mingw64.cmake \
    && cmake --build win64

FROM alpine/git:v2.56.1 AS stockfish_build

WORKDIR /git

RUN apk update \
    && apk add --no-cache make g++ \
    && apk add --no-cache git

RUN git clone https://github.com/official-stockfish/Stockfish.git

RUN cd Stockfish/src && make build

FROM node:26.14.0-alpine3.25 AS server

# COPY --from=stockfish_build /git/Stockfish/src/stockfish /engines/stockfish
COPY --from=engine_build /git/SandalBotV2/build/src/SandalBotV2 /engines/engine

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

COPY --from=static_build /dist /usr/share/nginx/html
COPY --from=engine_build /git/SandalBotV2/win64/src/SandalBotV2.exe /usr/share/nginx/html/engine.exe

EXPOSE 80 443

COPY nginx/nginx.conf /etc/nginx/templates/default.conf.template

CMD ["nginx", "-g", "daemon off;"]

FROM nginx:alpine3.24 AS nginx_dev

COPY --from=static_build /dist /usr/share/nginx/html
COPY --from=engine_build /git/SandalBotV2/win64/src/SandalBotV2.exe /usr/share/nginx/html/engine.exe

EXPOSE 80 443

RUN apk add --no-cache openssl

RUN mkdir -p etc/ssl && \
    openssl req -x509 -newkey rsa:4096 \
        -keyout etc/ssl/sandalbot_app.key \
        -out etc/ssl/sandalbot_app_chain.crt \
        -sha256 \
        -days 365 \
        -nodes \
        -subj "/CN=localhost"

COPY nginx/nginx.conf /etc/nginx/templates/default.conf.template

CMD ["nginx", "-g", "daemon off;"]

FROM node:26.14.0-alpine3.25 AS server_tests

COPY --from=engine_build /git/SandalBotV2/build/src/SandalBotV2 /engines/engine

WORKDIR /app

COPY server/package*.json ./

RUN npm ci

COPY server/ .

CMD ["npx", "playwright", "test"]
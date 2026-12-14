FROM alpine:3.24.4 AS engine_build

RUN apk update \
    && apk add --no-cache cmake make g++ \
    && apk add --no-cache git

RUN git clone https://github.com/AlekGayko/SandalBotV2.git

RUN cmake -S . -B build -DBUILD_TESTING=OFF -DBUILD_BENCHMARKS=OFF -DCMAKE_BUILD_TYPE=Release \
    && cmake --build build

FROM node:26.14.0-alpine3.25

COPY --from=engine_build /build/src/SandalBotV2 /engine/SandalBotV2

RUN apk add curl

WORKDIR /server

COPY package*.json ./

EXPOSE 80

RUN npm ci

COPY . .

RUN npx tsc

CMD ["npm", "start"]
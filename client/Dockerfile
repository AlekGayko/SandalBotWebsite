FROM node:26.14.0-alpine3.25

WORKDIR /app

COPY ./package*.json ./

EXPOSE 3000

RUN npm ci

CMD ["sh", "-c", "npm ci && exec npm run dev"]
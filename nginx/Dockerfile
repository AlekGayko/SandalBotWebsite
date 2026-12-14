FROM node:26.14.0-alpine3.25 AS static_build

COPY client/package*.json .

RUN npm ci

COPY client/. .

RUN npm run build

FROM nginx:alpine3.24

COPY --from=static_build /build /usr/share/nginx/html

EXPOSE 80 443

COPY nginx/nginx.conf /etc/nginx/templates/default.conf.template

CMD ["nginx", "-g", "daemon off;"]
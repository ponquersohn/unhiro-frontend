FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html env.d.ts vite.config.ts postcss.config.js tailwind.config.js tsconfig.json ./
COPY src/ src/
COPY favicon.svg ./
RUN npm run build

FROM nginx:1.27-alpine
ENV API_UPSTREAM=http://backend:8000 \
    DNS_RESOLVER=127.0.0.11
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 80

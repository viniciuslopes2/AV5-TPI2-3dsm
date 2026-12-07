FROM node:18-alpine

RUN apk add --no-cache curl

WORKDIR /usr/src/app

COPY package.json package-lock.json ./
RUN npm install

COPY . .

EXPOSE 3004
CMD ["node", "--import", "tsx", "src/servicos/governanca.ts"]

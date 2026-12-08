
FROM node:20-alpine


WORKDIR /app

# Копируем файлы зависимостей
COPY package*.json ./


RUN npm ci --only=production


COPY . .


EXPOSE 3000


CMD ["node", "server.js"]
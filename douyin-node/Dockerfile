FROM node:22-alpine

WORKDIR /app
COPY --chmod=644 app.mjs ./

ENV NODE_ENV=production \
    TZ=Asia/Shanghai

USER node

ENTRYPOINT ["node", "app.mjs"]
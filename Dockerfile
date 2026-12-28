FROM oven/bun:1

WORKDIR /app

COPY package.json ./
COPY src ./src
COPY public ./public
COPY data/knowledge-base.json ./data/knowledge-base.json
COPY data/NOTICE.txt ./data/NOTICE.txt

RUN mkdir -p /app/data && chown -R bun:bun /app

ENV NODE_ENV=production \
    SANTA_PUBLIC=1 \
    SANTA_HOST=0.0.0.0 \
    SANTA_PROVIDER=santa \
    SANTA_MODEL=santa-core-1 \
    SANTA_NO_OPEN=1 \
    PORT=3000

USER bun
EXPOSE 3000

CMD ["bun", "run", "src/server.ts"]

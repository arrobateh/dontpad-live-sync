FROM node:22-alpine AS execution
WORKDIR /src/execution
COPY execution/package*.json execution/install-assets.sh ./
RUN sh install-assets.sh

FROM golang:1.24-alpine AS build
WORKDIR /src
COPY go.mod ./
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/livepad ./cmd/livepad

FROM alpine:3.21
RUN addgroup -S livepad && adduser -S -G livepad livepad && mkdir -p /data && chown livepad:livepad /data
COPY --from=build /out/livepad /usr/local/bin/livepad
COPY --from=execution /src/execution/assets/ /usr/local/share/livepad/execution/
USER livepad:livepad
ENV LIVEPAD_ADDR=:8080 LIVEPAD_DATA_DIR=/data LIVEPAD_EXECUTION_DIR=/usr/local/share/livepad/execution
EXPOSE 8080
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
ENTRYPOINT ["/usr/local/bin/livepad"]

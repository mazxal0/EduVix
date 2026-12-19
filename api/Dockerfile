FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY . .
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go test -mod=readonly ./... && CGO_ENABLED=0 go build -mod=readonly -o /server .
FROM alpine:3.22
COPY --from=build /server /server
USER 65534:65534
EXPOSE 8080
CMD ["/server"]

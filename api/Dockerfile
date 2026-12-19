FROM golang:1.26-alpine AS build
WORKDIR /src
COPY . .
RUN go test -mod=readonly ./... && CGO_ENABLED=0 go build -mod=readonly -o /server .
FROM alpine:3.22
COPY --from=build /server /server
USER 65534:65534
EXPOSE 8080
CMD ["/server"]

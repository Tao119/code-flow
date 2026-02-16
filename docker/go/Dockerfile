FROM golang:1.22-bookworm

RUN go install github.com/go-delve/delve/cmd/dlv@latest

RUN apt-get update && apt-get install -y \
    python3 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 runner

COPY packages/tracers/go/tracer.py /tracer/tracer.py
RUN chmod -R 555 /tracer

USER runner
WORKDIR /code

ENTRYPOINT ["python3", "/tracer/tracer.py"]

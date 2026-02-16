FROM rust:1.83-bookworm

RUN apt-get update && apt-get install -y \
    lldb \
    python3 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 runner

COPY packages/tracers/rust/tracer.py /tracer/tracer.py
RUN chmod -R 555 /tracer

USER runner
WORKDIR /code

ENTRYPOINT ["python3", "/tracer/tracer.py"]

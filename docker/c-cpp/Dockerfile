FROM gcc:13-bookworm

RUN apt-get update && apt-get install -y \
    gdb \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 runner

COPY packages/tracers/c-cpp/tracer.py /tracer/tracer.py
RUN chmod -R 555 /tracer

USER runner
WORKDIR /code

ENTRYPOINT ["python3", "/tracer/tracer.py"]

FROM mcr.microsoft.com/dotnet/sdk:8.0

RUN apt-get update && apt-get install -y \
    python3 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 runner

COPY packages/tracers/csharp/tracer.py /tracer/tracer.py
RUN chmod -R 555 /tracer

USER runner
WORKDIR /code

ENTRYPOINT ["python3", "/tracer/tracer.py"]

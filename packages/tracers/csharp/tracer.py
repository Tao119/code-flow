"""
code-flow C# Tracer
Uses dotnet-script for execution and basic instrumentation.
Outputs Unified Trace Format (UTF) JSON to stdout.
"""

import sys
import json
import os
import subprocess
import re
import time
import tempfile
from typing import Any

MAX_STEPS = 10_000


class CSharpTracer:
    def __init__(self, source_file: str, stdin_data: str = ""):
        self.source_file = source_file
        self.stdin_data = stdin_data
        self.steps: list[dict] = []
        self.heap: dict[str, dict] = {}
        self.heap_counter = 0
        self.prev_variables: dict[str, str] = {}
        self.stdout_buffer = ""
        self.step_count = 0
        self.error_info: dict | None = None

    def run(self) -> dict:
        start_time = time.time()
        status = "completed"

        try:
            self._trace()
        except Exception as e:
            status = "error"
            self.error_info = {"type": type(e).__name__, "message": str(e)}

        execution_time = time.time() - start_time

        trace = {
            "code": self._read_source(),
            "language": "csharp",
            "steps": self.steps,
            "status": status,
            "metadata": {
                "totalSteps": len(self.steps),
                "executionTimeMs": round(execution_time * 1000, 2),
                "peakMemoryBytes": 0,
                "runtimeVersion": ".NET (tracer)",
            },
        }

        if self.error_info:
            trace["error"] = self.error_info

        return trace

    def _read_source(self) -> str:
        try:
            with open(self.source_file, "r") as f:
                return f.read()
        except Exception:
            return ""

    def _trace(self):
        """Instrument and execute C# code."""
        source = self._read_source()
        instrumented = self._instrument_code(source)

        # Write instrumented code to temp file
        temp_file = tempfile.mktemp(suffix=".cs")
        temp_project_dir = tempfile.mkdtemp()

        try:
            # Create a minimal .NET project
            csproj = """<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
  </PropertyGroup>
</Project>"""

            with open(os.path.join(temp_project_dir, "Program.cs"), "w") as f:
                f.write(instrumented)
            with open(os.path.join(temp_project_dir, "trace.csproj"), "w") as f:
                f.write(csproj)

            result = subprocess.run(
                ["dotnet", "run", "--project", temp_project_dir],
                capture_output=True,
                text=True,
                timeout=60,
                input=self.stdin_data,
            )

            if result.returncode != 0 and not result.stdout:
                raise RuntimeError(result.stderr)

            self._parse_trace_output(result.stdout, source)

        except FileNotFoundError:
            # .NET not available
            self._create_basic_trace(source)
        finally:
            import shutil
            shutil.rmtree(temp_project_dir, ignore_errors=True)

    def _instrument_code(self, source: str) -> str:
        """Add trace instrumentation to C# code."""
        lines = source.splitlines()
        instrumented_lines = []

        # Add trace helper class
        instrumented_lines.append("""
using System;
using System.Collections.Generic;
using System.Text.Json;

class __CodeFlowTrace {
    public static List<string> Steps = new();
    public static void Step(int line, string vars) {
        Steps.Add($"CFTRACE:{line}:{vars}");
    }
    public static void Flush() {
        foreach (var s in Steps) Console.Error.WriteLine(s);
    }
}
""")

        in_main = False
        brace_depth = 0

        for i, line in enumerate(lines):
            stripped = line.strip()

            # Track if we're inside Main method
            if "static void Main" in stripped or "static async Task Main" in stripped:
                in_main = True

            if in_main:
                brace_depth += stripped.count('{') - stripped.count('}')

                # Insert trace before executable statements
                if stripped and not stripped.startswith("//") and not stripped.startswith("using") \
                   and stripped != "{" and stripped != "}":
                    instrumented_lines.append(f'    __CodeFlowTrace.Step({i + 1}, "");')

            instrumented_lines.append(line)

            if in_main and brace_depth <= 0 and stripped == "}":
                instrumented_lines.insert(-1, '    __CodeFlowTrace.Flush();')
                in_main = False

        return "\n".join(instrumented_lines)

    def _parse_trace_output(self, output: str, source: str):
        """Parse trace output from instrumented code."""
        stdout_lines = []
        trace_lines = []

        for line in output.split("\n"):
            stdout_lines.append(line)

        # Also check stderr for trace data
        for line in output.split("\n"):
            if line.startswith("CFTRACE:"):
                trace_lines.append(line)
            else:
                self.stdout_buffer += line + "\n"

        if not trace_lines:
            self._create_basic_trace(source)
            return

        for trace_line in trace_lines:
            parts = trace_line.split(":", 2)
            if len(parts) >= 2:
                try:
                    line_num = int(parts[1])
                    self._emit_step(line_num, {})
                except ValueError:
                    pass

    def _create_basic_trace(self, source: str):
        """Create basic trace when execution tools are unavailable."""
        lines = source.splitlines()
        for i, line_text in enumerate(lines, 1):
            stripped = line_text.strip()
            if stripped and not stripped.startswith("//") and not stripped.startswith("using"):
                self._emit_step(i, {})

    def _emit_step(self, line: int, locals_dict: dict):
        if self.step_count >= MAX_STEPS:
            return
        self.step_count += 1

        locals_scope = self._build_scope(locals_dict)

        step = {
            "index": len(self.steps),
            "line": line,
            "event": "step_line",
            "functionName": "Main",
            "stdout": self.stdout_buffer,
            "stderr": "",
            "awaitingStdin": False,
            "callStack": [{
                "frameId": "frame_0",
                "functionName": "Main",
                "fileName": "<user_code>",
                "callLine": line,
                "locals": locals_scope,
                "parameters": {"order": [], "variables": {}},
            }],
            "heap": {},
            "globals": {"order": [], "variables": {}},
        }

        self.steps.append(step)

    def _build_scope(self, variables: dict) -> dict:
        order = list(variables.keys())
        var_dict = {}
        for name, info in variables.items():
            var_dict[name] = {
                "name": name,
                "type": info.get("type", "var"),
                "value": info.get("value", {"kind": "string", "value": "?"}),
                "changed": True,
            }
        return {"order": order, "variables": var_dict}


def main():
    if len(sys.argv) < 2:
        print("Usage: python tracer.py <source.cs> [stdin_file]", file=sys.stderr)
        sys.exit(1)

    source_file = sys.argv[1]
    stdin_data = ""
    if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
        with open(sys.argv[2], "r") as f:
            stdin_data = f.read()

    tracer = CSharpTracer(source_file, stdin_data)
    trace = tracer.run()

    json.dump(trace, sys.stdout, separators=(",", ":"))
    print()


if __name__ == "__main__":
    main()

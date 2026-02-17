"""
code-flow Go Tracer
Uses Delve debugger to capture execution state.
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
MAX_OUTPUT_SIZE = 1_000_000


class GoTracer:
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
        self.executable = ""
        self.goroutines: list[dict] = []
        self.channels: list[dict] = []

    def run(self) -> dict:
        start_time = time.time()
        status = "completed"

        try:
            self.executable = self._build()
            self._trace_with_delve()
        except BuildError as e:
            status = "error"
            self.error_info = {"type": "BuildError", "message": str(e)}
        except Exception as e:
            status = "error"
            self.error_info = {"type": type(e).__name__, "message": str(e)}
        finally:
            if self.executable and os.path.exists(self.executable):
                os.unlink(self.executable)

        execution_time = time.time() - start_time

        trace = {
            "code": self._read_source(),
            "language": "go",
            "steps": self.steps,
            "status": status,
            "metadata": {
                "totalSteps": len(self.steps),
                "executionTimeMs": round(execution_time * 1000, 2),
                "peakMemoryBytes": 0,
                "runtimeVersion": "go (Delve tracer)",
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

    def _build(self) -> str:
        fd, output = tempfile.mkstemp(suffix="")
        os.close(fd)
        cmd = ["go", "build", "-gcflags=-N -l", "-o", output, self.source_file]

        result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        if result.returncode != 0:
            raise BuildError(result.stderr)

        return output

    def _trace_with_delve(self):
        """Run with Delve debugger and capture state."""
        dlv_cmds = [
            "break main.main",
            "continue",
        ]

        for _ in range(MAX_STEPS):
            dlv_cmds.extend([
                "locals",
                "args",
                "goroutines",
                "stack",
                "next",
            ])

        dlv_cmds.append("exit")

        fd, cmd_file = tempfile.mkstemp(suffix=".dlv")
        os.close(fd)
        with open(cmd_file, "w") as f:
            f.write("\n".join(dlv_cmds))

        try:
            # Use dlv exec with init file
            result = subprocess.run(
                ["dlv", "exec", self.executable, "--init", cmd_file],
                capture_output=True,
                text=True,
                timeout=60,
                input="",
            )

            self._parse_delve_output(result.stdout)
        except FileNotFoundError:
            # Delve not available, create basic trace
            self._create_basic_trace()
        finally:
            if os.path.exists(cmd_file):
                os.unlink(cmd_file)

    def _parse_delve_output(self, output: str):
        """Parse Delve output to extract execution steps."""
        lines = output.split("\n")
        current_line = 0
        current_locals: dict[str, dict] = {}
        call_stack: list[dict] = []

        for raw_line in lines:
            line = raw_line.strip()
            # Strip Delve prompt prefix
            if line.startswith("(dlv)"):
                line = line[5:].strip()
            if self.step_count >= MAX_STEPS:
                break

            # Source location: "> main.main() ./file.go:10 (hits goroutine(1):1 ...)"
            loc_match = re.match(r'>\s+\w+\.(\w+)\(\).*:(\d+)', line)
            if loc_match:
                func_name = loc_match.group(1)
                new_line = int(loc_match.group(2))
                if new_line != current_line:
                    current_line = new_line
                    self._emit_step(current_line, current_locals, call_stack, func_name)

            # Variable: name = value (type)
            var_match = re.match(r'^(\w+)\s*=\s*(.+?)(?:\s*\(.*\))?$', line)
            if var_match and not line.startswith(">") and not line.startswith("Goroutine"):
                name = var_match.group(1)
                value_str = var_match.group(2)
                current_locals[name] = self._parse_go_value(name, value_str)

            # Goroutine info
            goroutine_match = re.match(r'^\*?\s*Goroutine\s+(\d+).*\[(\w+)\]', line)
            if goroutine_match:
                gid = int(goroutine_match.group(1))
                state = goroutine_match.group(2).lower()
                state_map = {
                    "running": "running", "sleep": "sleeping",
                    "chan receive": "waiting", "chan send": "waiting",
                    "select": "waiting", "dead": "dead",
                }
                self.goroutines.append({
                    "id": gid,
                    "state": state_map.get(state, "running"),
                    "currentFunction": "unknown",
                    "currentLine": current_line,
                })

            # Process exit
            if "exited" in line.lower() and ("status" in line.lower() or "normally" in line.lower()):
                break

    def _create_basic_trace(self):
        """Create basic trace when Delve is not available."""
        source = self._read_source()
        lines = source.splitlines()

        for i, line_text in enumerate(lines, 1):
            stripped = line_text.strip()
            if stripped and not stripped.startswith("//") and not stripped.startswith("package"):
                self._emit_step(i, {}, [], "main")

    def _truncate_output(self, text: str) -> str:
        if len(text) > MAX_OUTPUT_SIZE:
            return text[:MAX_OUTPUT_SIZE] + "\n[Output truncated]"
        return text

    def _emit_step(self, line: int, locals_dict: dict, call_stack: list, func_name: str = "main"):
        self.step_count += 1
        self.stdout_buffer = self._truncate_output(self.stdout_buffer)
        self.heap = {}
        self.heap_counter = 0

        locals_scope = self._build_scope(locals_dict)

        stack = list(call_stack) if call_stack else [{
            "frameId": "frame_0",
            "functionName": func_name,
            "fileName": "<user_code>",
            "callLine": line,
            "locals": locals_scope,
            "parameters": {"order": [], "variables": {}},
        }]

        if stack:
            stack[0] = {**stack[0], "locals": locals_scope}

        step = {
            "index": len(self.steps),
            "line": line,
            "event": "step_line",
            "functionName": func_name,
            "stdout": self.stdout_buffer,
            "stderr": "",
            "awaitingStdin": False,
            "callStack": stack,
            "heap": self.heap,
            "globals": {"order": [], "variables": {}},
            "extensions": {
                "go": {
                    "goroutines": self.goroutines[-5:] if self.goroutines else [],
                    "channels": self.channels,
                }
            },
        }

        self.steps.append(step)

    def _build_scope(self, variables: dict) -> dict:
        order = []
        var_dict = {}

        for name, info in variables.items():
            order.append(name)
            prev_key = f"local:{name}"
            prev_val = self.prev_variables.get(prev_key, "")
            current_val = json.dumps(info.get("value", {}))
            changed = prev_val != current_val
            self.prev_variables[prev_key] = current_val

            var_dict[name] = {
                "name": name,
                "type": info.get("type", "unknown"),
                "value": info.get("value", {"kind": "string", "value": "?"}),
                "changed": changed,
            }

        return {"order": order, "variables": var_dict}

    def _parse_go_value(self, name: str, value_str: str) -> dict:
        value_str = value_str.strip()

        int_match = re.match(r'^(-?\d+)$', value_str)
        if int_match:
            return {"type": "int", "value": {"kind": "int", "value": int(int_match.group(1))}}

        float_match = re.match(r'^(-?\d+\.\d+)$', value_str)
        if float_match:
            return {"type": "float64", "value": {"kind": "float", "value": float(float_match.group(1))}}

        if value_str in ("true", "false"):
            return {"type": "bool", "value": {"kind": "bool", "value": value_str == "true"}}

        str_match = re.match(r'^"(.*)"$', value_str)
        if str_match:
            return {"type": "string", "value": {"kind": "string", "value": str_match.group(1)}}

        if value_str == "nil":
            return {"type": "nil", "value": {"kind": "null"}}

        return {"type": "unknown", "value": {"kind": "string", "value": value_str[:500]}}


class BuildError(Exception):
    pass


def main():
    if len(sys.argv) < 2:
        print("Usage: python tracer.py <source.go> [stdin_file]", file=sys.stderr)
        sys.exit(1)

    source_file = sys.argv[1]
    stdin_data = ""
    if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
        with open(sys.argv[2], "r") as f:
            stdin_data = f.read()

    tracer = GoTracer(source_file, stdin_data)
    trace = tracer.run()

    json.dump(trace, sys.stdout, separators=(",", ":"))
    print()


if __name__ == "__main__":
    main()

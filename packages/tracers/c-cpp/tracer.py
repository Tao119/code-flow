"""
code-flow C/C++ Tracer
Uses GDB Machine Interface (MI) via subprocess to capture execution state.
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


class GDBTracer:
    def __init__(self, source_file: str, language: str = "c", stdin_data: str = ""):
        self.source_file = source_file
        self.language = language
        self.stdin_data = stdin_data
        self.steps: list[dict] = []
        self.heap: dict[str, dict] = {}
        self.heap_counter = 0
        self.prev_variables: dict[str, str] = {}
        self.stdout_buffer = ""
        self.step_count = 0
        self.error_info: dict | None = None
        self.executable = ""
        self.allocations: list[dict] = []
        self.pointers: list[dict] = []
        self.memory_issues: list[dict] = []

    def run(self) -> dict:
        start_time = time.time()
        status = "completed"

        try:
            self.executable = self._compile()
            self._trace_with_gdb()
        except CompilationError as e:
            status = "error"
            self.error_info = {
                "type": "CompilationError",
                "message": str(e),
            }
        except Exception as e:
            status = "error"
            self.error_info = {
                "type": type(e).__name__,
                "message": str(e),
            }
        finally:
            if self.executable and os.path.exists(self.executable):
                os.unlink(self.executable)

        execution_time = time.time() - start_time
        compiler = "gcc" if self.language == "c" else "g++"

        trace = {
            "code": self._read_source(),
            "language": self.language,
            "steps": self.steps,
            "status": status,
            "metadata": {
                "totalSteps": len(self.steps),
                "executionTimeMs": round(execution_time * 1000, 2),
                "peakMemoryBytes": 0,
                "runtimeVersion": f"{compiler} (GDB tracer)",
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

    def _compile(self) -> str:
        compiler = "gcc" if self.language == "c" else "g++"
        fd, output = tempfile.mkstemp(suffix=".out")
        os.close(fd)

        cmd = [
            compiler, "-g", "-O0",
            "-fsanitize=address",
            "-fno-omit-frame-pointer",
            self.source_file,
            "-o", output,
        ]

        if self.language == "cpp":
            cmd.insert(1, "-std=c++17")
        else:
            cmd.insert(1, "-std=c11")

        result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)

        if result.returncode != 0:
            raise CompilationError(result.stderr)

        return output

    def _trace_with_gdb(self):
        """Run the executable under GDB and capture state at each line."""
        source_lines = self._read_source().splitlines()

        # Build GDB commands script
        gdb_cmds = [
            "set pagination off",
            "set print pretty off",
            "set print elements 100",
            "set confirm off",
            f'file "{self.executable}"',
            "break main",
            "run",
        ]

        # Step through and capture at each point
        for _ in range(MAX_STEPS):
            gdb_cmds.extend([
                "info line",
                "info locals",
                "info args",
                "backtrace",
                "next",
            ])

        gdb_cmds.append("quit")

        # Write commands to temp file
        fd, cmd_file = tempfile.mkstemp(suffix=".gdb")
        os.close(fd)
        with open(cmd_file, "w") as f:
            f.write("\n".join(gdb_cmds))

        try:
            stdin_input = self.stdin_data if self.stdin_data else None
            result = subprocess.run(
                ["gdb", "--batch", "-x", cmd_file],
                capture_output=True,
                text=True,
                timeout=60,
                input=stdin_input,
            )

            self._parse_gdb_output(result.stdout, source_lines)
        finally:
            if os.path.exists(cmd_file):
                os.unlink(cmd_file)

    def _parse_gdb_output(self, output: str, source_lines: list[str]):
        """Parse GDB batch output to extract execution steps."""
        lines = output.split("\n")
        i = 0
        current_line = 0
        current_locals: dict[str, dict] = {}
        current_args: dict[str, dict] = {}
        call_stack: list[dict] = []

        while i < len(lines) and self.step_count < MAX_STEPS:
            line = lines[i].strip()

            # Detect current source line: "Line N of ..."
            line_match = re.match(r'Line\s+(\d+)\s+of\s+"[^"]*"', line)
            if line_match:
                new_line = int(line_match.group(1))
                if new_line != current_line and new_line > 0:
                    current_line = new_line
                    self._emit_step(current_line, current_locals, current_args, call_stack)

            # Parse local variables
            local_match = re.match(r'^(\w+)\s*=\s*(.+)', line)
            if local_match and not line.startswith("Breakpoint") and not line.startswith("#"):
                name = local_match.group(1)
                value_str = local_match.group(2)
                current_locals[name] = self._parse_gdb_value(name, value_str)

            # Parse backtrace
            bt_match = re.match(r'^#(\d+)\s+(?:0x[0-9a-f]+\s+in\s+)?(\w+)\s*\(', line)
            if bt_match:
                frame_idx = int(bt_match.group(1))
                func_name = bt_match.group(2)
                if frame_idx == 0:
                    call_stack = []
                call_stack.append({
                    "frameId": f"frame_{frame_idx}",
                    "functionName": func_name,
                    "fileName": "<user_code>",
                    "callLine": current_line,
                    "locals": {"order": [], "variables": {}},
                    "parameters": {"order": [], "variables": {}},
                })

            # Detect program exit
            if "exited normally" in line or "exited with code" in line:
                break

            # Detect runtime errors
            if "SIGABRT" in line or "SIGSEGV" in line:
                signal = "SIGSEGV" if "SIGSEGV" in line else "SIGABRT"
                self.error_info = {
                    "type": "RuntimeError",
                    "message": f"Program received {signal}",
                    "line": current_line,
                }
                break

            i += 1

    def _truncate_output(self, text: str) -> str:
        if len(text) > MAX_OUTPUT_SIZE:
            return text[:MAX_OUTPUT_SIZE] + "\n[Output truncated]"
        return text

    def _emit_step(self, line: int, locals_dict: dict, args_dict: dict, call_stack: list):
        """Create an execution step from current state."""
        self.step_count += 1
        self.stdout_buffer = self._truncate_output(self.stdout_buffer)
        self.heap = {}
        self.heap_counter = 0

        globals_scope = {"order": [], "variables": {}}
        locals_scope = self._build_scope(locals_dict)
        params_scope = self._build_scope(args_dict)

        # Update call stack with variable info
        stack = list(call_stack) if call_stack else [{
            "frameId": "frame_0",
            "functionName": "main",
            "fileName": "<user_code>",
            "callLine": line,
            "locals": locals_scope,
            "parameters": params_scope,
        }]

        if stack:
            stack[0] = {
                **stack[0],
                "locals": locals_scope,
                "parameters": params_scope,
            }

        step = {
            "index": len(self.steps),
            "line": line,
            "event": "step_line",
            "functionName": stack[0]["functionName"] if stack else "main",
            "stdout": self.stdout_buffer,
            "stderr": "",
            "awaitingStdin": False,
            "callStack": stack,
            "heap": self.heap,
            "globals": globals_scope,
            "extensions": {
                "c": {
                    "allocations": self.allocations,
                    "pointers": self.pointers,
                    "memoryIssues": self.memory_issues,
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

            var_entry = {
                "name": name,
                "type": info.get("type", "unknown"),
                "value": info.get("value", {"kind": "string", "value": "?"}),
                "changed": changed,
            }

            # Add pointer info
            if info.get("pointer_info"):
                var_entry["pointerInfo"] = info["pointer_info"]

            if info.get("address"):
                var_entry["address"] = info["address"]

            var_dict[name] = var_entry

        return {"order": order, "variables": var_dict}

    def _parse_gdb_value(self, name: str, value_str: str) -> dict:
        """Parse a GDB value string into TracedValue format."""
        value_str = value_str.strip()

        # Pointer
        ptr_match = re.match(r'^\(([^)]+)\s*\*\)\s*(0x[0-9a-f]+)', value_str)
        if ptr_match:
            pointee_type = ptr_match.group(1)
            address = ptr_match.group(2)
            is_null = address == "0x0"
            return {
                "type": f"{pointee_type}*",
                "value": {"kind": "pointer", "address": address, "pointsTo": None if is_null else address},
                "pointer_info": {
                    "rawAddress": address,
                    "pointsTo": None if is_null else address,
                    "valid": not is_null,
                    "isNull": is_null,
                    "indirectionLevel": 1,
                },
                "address": address,
            }

        # Integer
        int_match = re.match(r'^(-?\d+)$', value_str)
        if int_match:
            return {"type": "int", "value": {"kind": "int", "value": int(int_match.group(1))}}

        # Float
        float_match = re.match(r'^(-?\d+\.?\d*(?:e[+-]?\d+)?)$', value_str)
        if float_match:
            return {"type": "double", "value": {"kind": "float", "value": float(float_match.group(1))}}

        # String
        str_match = re.match(r'^"(.*)"', value_str)
        if str_match:
            return {"type": "char*", "value": {"kind": "string", "value": str_match.group(1)}}

        # Char
        char_match = re.match(r"^'(.)'", value_str)
        if char_match:
            return {"type": "char", "value": {"kind": "char", "value": char_match.group(1)}}

        # Struct/array - represented as string for now
        return {"type": "unknown", "value": {"kind": "string", "value": value_str[:MAX_STEPS]}}


class CompilationError(Exception):
    pass


def main():
    if len(sys.argv) < 2:
        print("Usage: python tracer.py <source_file> [stdin_file] [language]", file=sys.stderr)
        sys.exit(1)

    source_file = sys.argv[1]
    stdin_data = ""
    language = "c"

    if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
        with open(sys.argv[2], "r") as f:
            stdin_data = f.read()

    if len(sys.argv) > 3:
        language = sys.argv[3]

    # Detect language from extension if not specified
    if source_file.endswith(".cpp") or source_file.endswith(".cc"):
        language = "cpp"

    tracer = GDBTracer(source_file, language, stdin_data)
    trace = tracer.run()

    json.dump(trace, sys.stdout, separators=(",", ":"))
    print()


if __name__ == "__main__":
    main()

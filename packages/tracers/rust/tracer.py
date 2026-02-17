"""
code-flow Rust Tracer
Uses LLDB to capture runtime state + simple static analysis for ownership.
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


class RustTracer:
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
        # Ownership tracking
        self.ownership_events: list[dict] = []
        self.active_borrows: list[dict] = []
        self.ownership_map: dict[str, dict] = {}

    def run(self) -> dict:
        start_time = time.time()
        status = "completed"

        try:
            self.executable = self._compile()
            self._analyze_ownership()
            self._trace_with_lldb()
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

        trace = {
            "code": self._read_source(),
            "language": "rust",
            "steps": self.steps,
            "status": status,
            "metadata": {
                "totalSteps": len(self.steps),
                "executionTimeMs": round(execution_time * 1000, 2),
                "peakMemoryBytes": 0,
                "runtimeVersion": "rustc (LLDB tracer)",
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
        fd, output = tempfile.mkstemp(suffix="")
        os.close(fd)
        cmd = ["rustc", "-g", "-C", "opt-level=0", self.source_file, "-o", output]

        result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)

        if result.returncode != 0:
            raise CompilationError(result.stderr)

        return output

    def _analyze_ownership(self):
        """Static analysis of ownership patterns from source code."""
        source = self._read_source()
        lines = source.splitlines()

        borrow_id = 0
        scope_stack: list[set[str]] = [set()]

        for i, line in enumerate(lines, 1):
            stripped = line.strip()

            # Track scope entries
            if "{" in stripped and stripped != "}":
                scope_stack.append(set())

            # Detect moves: let x = y (where y is a previously declared owned type)
            move_match = re.match(r'let\s+(?:mut\s+)?(\w+)\s*=\s*(\w+)\s*;', stripped)
            if move_match:
                to_var = move_match.group(1)
                from_var = move_match.group(2)
                if from_var in self.ownership_map:
                    self.ownership_events.append({
                        "kind": "move",
                        "from": from_var,
                        "to": to_var,
                        "line": i,
                    })
                    self.ownership_map[to_var] = {
                        "owner": to_var, "moved": False,
                        "borrowed": False, "borrowCount": 0,
                    }
                    self.ownership_map[from_var]["moved"] = True
                    if scope_stack:
                        scope_stack[-1].add(to_var)

            # Detect owned String/Vec creation
            owned_match = re.match(
                r'let\s+(?:mut\s+)?(\w+)\s*(?::\s*\S+\s*)?=\s*(?:String::from|Vec::new|vec!\[|Box::new)',
                stripped
            )
            if owned_match:
                var_name = owned_match.group(1)
                self.ownership_map[var_name] = {
                    "owner": var_name, "moved": False,
                    "borrowed": False, "borrowCount": 0,
                }
                if scope_stack:
                    scope_stack[-1].add(var_name)

            # Detect simple let bindings
            let_match = re.match(r'let\s+(?:mut\s+)?(\w+)\s*(?::\s*\S+\s*)?=\s*(.+);', stripped)
            if let_match and not owned_match and not move_match:
                var_name = let_match.group(1)
                if var_name not in self.ownership_map:
                    self.ownership_map[var_name] = {
                        "owner": var_name, "moved": False,
                        "borrowed": False, "borrowCount": 0,
                    }
                if scope_stack:
                    scope_stack[-1].add(var_name)

            # Detect shared borrows: &var
            borrow_match = re.findall(r'&(\w+)', stripped)
            for borrowed_var in borrow_match:
                if borrowed_var == "mut":
                    continue
                if borrowed_var in self.ownership_map:
                    borrow_id += 1
                    self.active_borrows.append({
                        "borrowId": f"borrow_{borrow_id}",
                        "borrower": f"ref_{borrowed_var}",
                        "borrowedFrom": borrowed_var,
                        "kind": "shared",
                        "startLine": i,
                        "startStep": len(self.steps),
                        "active": True,
                    })
                    self.ownership_events.append({
                        "kind": "borrow_start",
                        "from": borrowed_var,
                        "line": i,
                    })
                    self.ownership_map[borrowed_var]["borrowed"] = True
                    self.ownership_map[borrowed_var]["borrowCount"] += 1
                    self.ownership_map[borrowed_var]["borrowType"] = "shared"

            # Detect mutable borrows: &mut var
            mut_borrow_match = re.findall(r'&mut\s+(\w+)', stripped)
            for borrowed_var in mut_borrow_match:
                if borrowed_var in self.ownership_map:
                    borrow_id += 1
                    self.active_borrows.append({
                        "borrowId": f"borrow_{borrow_id}",
                        "borrower": f"ref_mut_{borrowed_var}",
                        "borrowedFrom": borrowed_var,
                        "kind": "mutable",
                        "startLine": i,
                        "startStep": len(self.steps),
                        "active": True,
                    })
                    self.ownership_events.append({
                        "kind": "borrow_start",
                        "from": borrowed_var,
                        "line": i,
                    })
                    self.ownership_map[borrowed_var]["borrowed"] = True
                    self.ownership_map[borrowed_var]["borrowCount"] += 1
                    self.ownership_map[borrowed_var]["borrowType"] = "mutable"

            # Detect drops (end of scope with })
            if stripped == "}" and len(scope_stack) > 0:
                scope_vars = scope_stack.pop() if len(scope_stack) > 1 else scope_stack[0]
                for var_name in scope_vars:
                    info = self.ownership_map.get(var_name, {})
                    if not info.get("moved", True):
                        self.ownership_events.append({
                            "kind": "drop",
                            "from": var_name,
                            "line": i,
                        })
                        del self.ownership_map[var_name]
                if len(scope_stack) == 0:
                    scope_stack.append(set())

    def _trace_with_lldb(self):
        """Run the executable under LLDB and capture state at each line."""
        lldb_cmds = [
            f'file "{self.executable}"',
            "breakpoint set --name main",
            "run",
        ]

        for _ in range(MAX_STEPS):
            lldb_cmds.extend([
                "frame variable",
                "thread backtrace",
                "thread step-over",
            ])

        lldb_cmds.append("quit")

        fd, cmd_file = tempfile.mkstemp(suffix=".lldb")
        os.close(fd)
        with open(cmd_file, "w") as f:
            f.write("\n".join(lldb_cmds))

        try:
            result = subprocess.run(
                ["lldb", "--batch", "-s", cmd_file],
                capture_output=True,
                text=True,
                timeout=60,
            )

            self._parse_lldb_output(result.stdout)
        except FileNotFoundError:
            # LLDB not available, create minimal trace from static analysis
            self._create_static_only_trace()
        finally:
            if os.path.exists(cmd_file):
                os.unlink(cmd_file)

    def _parse_lldb_output(self, output: str):
        """Parse LLDB output to extract execution steps."""
        lines = output.split("\n")
        current_line = 0
        current_locals: dict[str, dict] = {}
        call_stack: list[dict] = []

        for raw_line in lines:
            line = raw_line.strip()
            if self.step_count >= MAX_STEPS:
                break

            # Source line indicator
            source_match = re.match(r'.*\.rs:(\d+)', line)
            if source_match and "breakpoint" not in line.lower():
                new_line = int(source_match.group(1))
                if new_line != current_line and new_line > 0:
                    current_line = new_line
                    self._emit_step(current_line, current_locals, call_stack)

            # Variable: (type) name = value
            var_match = re.match(r'\(([^)]+)\)\s+(\w+)\s*=\s*(.+)', line)
            if var_match:
                type_name = var_match.group(1)
                var_name = var_match.group(2)
                value_str = var_match.group(3)
                current_locals[var_name] = self._parse_rust_value(var_name, type_name, value_str)

            # Backtrace frame
            bt_match = re.match(r'.*frame\s+#(\d+).*`(\w+)', line)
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

            # Process exit
            if ("exited with status" in line) or ("Process" in line and "exited" in line):
                break

    def _create_static_only_trace(self):
        """Create a trace from static analysis only when LLDB is unavailable."""
        source = self._read_source()
        lines = source.splitlines()

        for i, line_text in enumerate(lines, 1):
            if line_text.strip() and not line_text.strip().startswith("//"):
                self._emit_step(i, {}, [])

    def _truncate_output(self, text: str) -> str:
        if len(text) > MAX_OUTPUT_SIZE:
            return text[:MAX_OUTPUT_SIZE] + "\n[Output truncated]"
        return text

    def _emit_step(self, line: int, locals_dict: dict, call_stack: list):
        self.step_count += 1
        self.stdout_buffer = self._truncate_output(self.stdout_buffer)
        self.heap = {}
        self.heap_counter = 0

        locals_scope = self._build_scope(locals_dict)

        # Add ownership info to variables
        for name in locals_scope["variables"]:
            if name in self.ownership_map:
                locals_scope["variables"][name]["ownership"] = self.ownership_map[name]

        stack = list(call_stack) if call_stack else [{
            "frameId": "frame_0",
            "functionName": "main",
            "fileName": "<user_code>",
            "callLine": line,
            "locals": locals_scope,
            "parameters": {"order": [], "variables": {}},
        }]

        if stack:
            stack[0] = {**stack[0], "locals": locals_scope}

        # Filter ownership events up to this line
        events_so_far = [e for e in self.ownership_events if e["line"] <= line]
        borrows_active = [b for b in self.active_borrows if b["startLine"] <= line]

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
            "globals": {"order": [], "variables": {}},
            "extensions": {
                "rust": {
                    "activeBorrows": borrows_active,
                    "activeLifetimes": [],
                    "ownershipEvents": events_so_far,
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

    def _parse_rust_value(self, name: str, type_name: str, value_str: str) -> dict:
        value_str = value_str.strip()

        # String type
        if "String" in type_name or "str" in type_name:
            str_match = re.search(r'"([^"]*)"', value_str)
            if str_match:
                return {"type": type_name, "value": {"kind": "string", "value": str_match.group(1)}}

        # Integer
        int_match = re.match(r'^(-?\d+)$', value_str)
        if int_match:
            return {"type": type_name, "value": {"kind": "int", "value": int(int_match.group(1))}}

        # Bool
        if value_str in ("true", "false"):
            return {"type": type_name, "value": {"kind": "bool", "value": value_str == "true"}}

        # Moved value
        if "<moved>" in value_str or "invalid" in value_str.lower():
            return {"type": type_name, "value": {"kind": "moved"}}

        return {"type": type_name, "value": {"kind": "string", "value": value_str[:500]}}


class CompilationError(Exception):
    pass


def main():
    if len(sys.argv) < 2:
        print("Usage: python tracer.py <source.rs> [stdin_file]", file=sys.stderr)
        sys.exit(1)

    source_file = sys.argv[1]
    stdin_data = ""
    if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
        with open(sys.argv[2], "r") as f:
            stdin_data = f.read()

    tracer = RustTracer(source_file, stdin_data)
    trace = tracer.run()

    json.dump(trace, sys.stdout, separators=(",", ":"))
    print()


if __name__ == "__main__":
    main()

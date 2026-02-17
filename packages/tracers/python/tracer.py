"""
code-flow Python Tracer
Uses sys.settrace to capture line-by-line execution state.
Outputs Unified Trace Format (UTF) JSON to stdout.
"""

import sys
import json
import time
import traceback
import io
import copy
from typing import Any

MAX_STEPS = 10_000
MAX_STRING_LENGTH = 500
MAX_COLLECTION_SIZE = 100
MAX_DEPTH = 5
MAX_OUTPUT_SIZE = 1_000_000

class PythonTracer:
    def __init__(self, code: str, stdin_data: str = ""):
        self.code = code
        self.stdin_data = stdin_data
        self.steps: list[dict] = []
        self.heap: dict[str, dict] = {}
        self.heap_counter = 0
        self.object_id_map: dict[int, str] = {}
        self.prev_variables: dict[str, Any] = {}
        self.stdout_capture = io.StringIO()
        self.stderr_capture = io.StringIO()
        self.start_time = 0.0
        self.step_count = 0
        self.error_info: dict | None = None

    def run(self) -> dict:
        """Execute the code and return the execution trace."""
        self.start_time = time.time()

        # Redirect stdin
        sys.stdin = io.StringIO(self.stdin_data)

        # Redirect stdout/stderr
        old_stdout = sys.stdout
        old_stderr = sys.stderr
        sys.stdout = self.stdout_capture
        sys.stderr = self.stderr_capture

        status = "completed"

        try:
            compiled = compile(self.code, "<user_code>", "exec")
            namespace: dict[str, Any] = {"__name__": "__main__"}
            sys.settrace(self._trace_callback)
            exec(compiled, namespace)
        except StepLimitExceeded:
            status = "timeout"
        except MemoryError:
            status = "oom"
        except Exception as e:
            status = "error"
            self.error_info = {
                "type": type(e).__name__,
                "message": str(e),
                "traceback": traceback.format_exc(),
            }
            # Try to get line number from traceback
            tb = e.__traceback__
            while tb and tb.tb_next:
                tb = tb.tb_next
            if tb and tb.tb_frame.f_code.co_filename == "<user_code>":
                self.error_info["line"] = tb.tb_lineno
        finally:
            sys.settrace(None)
            sys.stdout = old_stdout
            sys.stderr = old_stderr
            sys.stdin = sys.__stdin__

        execution_time = time.time() - self.start_time

        trace = {
            "code": self.code,
            "language": "python",
            "steps": self.steps,
            "status": status,
            "metadata": {
                "totalSteps": len(self.steps),
                "executionTimeMs": round(execution_time * 1000, 2),
                "peakMemoryBytes": 0,
                "runtimeVersion": f"Python {sys.version.split()[0]}",
            },
        }

        if self.error_info:
            trace["error"] = self.error_info

        return trace

    def _truncate_output(self, text: str) -> str:
        if len(text) > MAX_OUTPUT_SIZE:
            return text[:MAX_OUTPUT_SIZE] + "\n[Output truncated]"
        return text

    def _trace_callback(self, frame, event, arg):
        """sys.settrace callback - captures execution state at each step."""
        # Only trace user code
        if frame.f_code.co_filename != "<user_code>":
            return self._trace_callback

        if self.step_count >= MAX_STEPS:
            raise StepLimitExceeded()

        if event in ("line", "call", "return", "exception"):
            self._capture_step(frame, event, arg)

        return self._trace_callback

    def _capture_step(self, frame, event: str, arg):
        """Capture the complete program state at this execution point."""
        self.step_count += 1

        # Reset heap for this step
        self.heap = {}
        self.object_id_map = {}
        self.heap_counter = 0

        # Map event names
        event_map = {
            "line": "step_line",
            "call": "call",
            "return": "return",
            "exception": "exception",
        }

        # Build call stack
        call_stack = self._build_call_stack(frame)

        # Build globals from the bottom frame
        bottom_frame = frame
        while bottom_frame.f_back and bottom_frame.f_back.f_code.co_filename == "<user_code>":
            bottom_frame = bottom_frame.f_back
        globals_scope = self._build_scope(bottom_frame.f_locals, is_global=True)

        # Build return value for return events
        return_value = None
        if event == "return" and arg is not None:
            return_value = self._serialize_value(arg)

        step: dict[str, Any] = {
            "index": len(self.steps),
            "line": frame.f_lineno,
            "event": event_map.get(event, "step_line"),
            "functionName": frame.f_code.co_name if frame.f_code.co_name != "<module>" else "<module>",
            "stdout": self._truncate_output(self.stdout_capture.getvalue()),
            "stderr": self._truncate_output(self.stderr_capture.getvalue()),
            "awaitingStdin": False,
            "callStack": call_stack,
            "heap": self.heap,
            "globals": globals_scope,
        }

        # Add return value to current frame
        if return_value and call_stack:
            call_stack[-1]["returnValue"] = return_value

        self.steps.append(step)

    def _build_call_stack(self, frame) -> list[dict]:
        """Build the call stack from current frame up."""
        frames = []
        f = frame
        while f and f.f_code.co_filename == "<user_code>":
            frames.append(f)
            f = f.f_back

        stack = []
        for i, f in enumerate(reversed(frames)):
            func_name = f.f_code.co_name
            if func_name == "<module>":
                func_name = "<module>"

            # Separate parameters from locals
            params = {}
            locals_dict = {}
            param_names = list(f.f_code.co_varnames[:f.f_code.co_argcount])

            for name, value in f.f_locals.items():
                if name.startswith("__") and name.endswith("__"):
                    continue
                if name in param_names:
                    params[name] = value
                else:
                    locals_dict[name] = value

            param_scope = self._build_scope(params)
            local_scope = self._build_scope(locals_dict)

            stack.append({
                "frameId": f"frame_{i}",
                "functionName": func_name,
                "fileName": "<user_code>",
                "callLine": f.f_lineno,
                "locals": local_scope,
                "parameters": param_scope,
            })

        return stack

    def _build_scope(self, variables: dict, is_global: bool = False) -> dict:
        """Build an OrderedScope from a dict of variables."""
        order = []
        var_dict = {}

        for name, value in variables.items():
            # Skip dunder variables and modules
            if name.startswith("__") and name.endswith("__"):
                continue
            if is_global and hasattr(value, "__module__") and callable(value):
                # Include user-defined functions but skip imported ones
                if not hasattr(value, "__code__") or value.__code__.co_filename != "<user_code>":
                    continue

            order.append(name)
            serialized = self._serialize_value(value)
            type_name = type(value).__name__

            # Detect changes
            prev_key = f"{'global' if is_global else 'local'}:{name}"
            changed = prev_key not in self.prev_variables or not self._values_equal(
                self.prev_variables.get(prev_key), value
            )
            self.prev_variables[prev_key] = self._safe_copy(value)

            var_dict[name] = {
                "name": name,
                "type": type_name,
                "value": serialized,
                "changed": changed,
            }

        return {"order": order, "variables": var_dict}

    def _serialize_value(self, value: Any, depth: int = 0) -> dict:
        """Serialize a Python value to TracedValue format."""
        if depth > MAX_DEPTH:
            return {"kind": "string", "value": "..."}

        if value is None:
            return {"kind": "null"}

        if isinstance(value, bool):
            return {"kind": "bool", "value": value}

        if isinstance(value, int):
            return {"kind": "int", "value": value}

        if isinstance(value, float):
            return {"kind": "float", "value": value}

        if isinstance(value, str):
            truncated = value[:MAX_STRING_LENGTH]
            if len(value) > MAX_STRING_LENGTH:
                truncated += "..."
            return {"kind": "string", "value": truncated}

        # Complex objects -> heap reference
        if isinstance(value, (list, tuple, dict, set, frozenset)):
            return self._serialize_heap_object(value, depth)

        # User-defined objects
        if hasattr(value, "__dict__") and not callable(value):
            return self._serialize_heap_object(value, depth)

        # Functions
        if callable(value):
            return {"kind": "string", "value": f"<function {getattr(value, '__name__', '?')}>"}

        # Fallback
        try:
            return {"kind": "string", "value": repr(value)[:MAX_STRING_LENGTH]}
        except Exception:
            return {"kind": "string", "value": "<unrepresentable>"}

    def _serialize_heap_object(self, value: Any, depth: int) -> dict:
        """Serialize a complex object and store it on the heap."""
        obj_id = id(value)

        # Check if already on heap
        if obj_id in self.object_id_map:
            return {"kind": "ref", "address": self.object_id_map[obj_id]}

        # Assign heap address
        address = f"heap_{self.heap_counter}"
        self.heap_counter += 1
        self.object_id_map[obj_id] = address

        type_name = type(value).__name__

        if isinstance(value, list):
            elements = [
                self._serialize_value(v, depth + 1)
                for v in value[:MAX_COLLECTION_SIZE]
            ]
            self.heap[address] = {
                "address": address,
                "type": type_name,
                "kind": "list",
                "content": {"kind": "sequence", "elements": elements},
            }

        elif isinstance(value, tuple):
            elements = [
                self._serialize_value(v, depth + 1)
                for v in value[:MAX_COLLECTION_SIZE]
            ]
            self.heap[address] = {
                "address": address,
                "type": type_name,
                "kind": "tuple",
                "content": {"kind": "sequence", "elements": elements},
            }

        elif isinstance(value, dict):
            entries = [
                {
                    "key": self._serialize_value(k, depth + 1),
                    "value": self._serialize_value(v, depth + 1),
                }
                for k, v in list(value.items())[:MAX_COLLECTION_SIZE]
            ]
            self.heap[address] = {
                "address": address,
                "type": type_name,
                "kind": "dict",
                "content": {"kind": "mapping", "entries": entries},
            }

        elif isinstance(value, (set, frozenset)):
            elements = [
                self._serialize_value(v, depth + 1)
                for v in list(value)[:MAX_COLLECTION_SIZE]
            ]
            self.heap[address] = {
                "address": address,
                "type": type_name,
                "kind": "set",
                "content": {"kind": "set_entries", "elements": elements},
            }

        elif hasattr(value, "__dict__"):
            entries = [
                {
                    "name": name,
                    "value": self._serialize_value(val, depth + 1),
                }
                for name, val in vars(value).items()
                if not name.startswith("_")
            ][:MAX_COLLECTION_SIZE]
            self.heap[address] = {
                "address": address,
                "type": type_name,
                "kind": "object",
                "content": {"kind": "fields", "entries": entries},
            }

        return {"kind": "ref", "address": address}

    def _values_equal(self, a: Any, b: Any) -> bool:
        """Safely compare two values for equality."""
        try:
            if type(a) != type(b):
                return False
            return a == b
        except Exception:
            return a is b

    def _safe_copy(self, value: Any) -> Any:
        """Create a safe shallow copy for change detection."""
        try:
            if isinstance(value, (int, float, str, bool, type(None))):
                return value
            return copy.copy(value)
        except Exception:
            return value


class StepLimitExceeded(Exception):
    """Raised when the maximum step count is reached."""
    pass


def main():
    """Entry point for the tracer. Reads code from file or stdin."""
    if len(sys.argv) > 1:
        code_file = sys.argv[1]
        with open(code_file, "r") as f:
            code = f.read()
    else:
        code = sys.stdin.read()

    stdin_data = ""
    if len(sys.argv) > 2:
        stdin_file = sys.argv[2]
        with open(stdin_file, "r") as f:
            stdin_data = f.read()

    tracer = PythonTracer(code, stdin_data)
    trace = tracer.run()

    # Output as JSON to stdout
    json.dump(trace, sys.__stdout__, separators=(",", ":"))
    sys.__stdout__.write("\n")


if __name__ == "__main__":
    main()

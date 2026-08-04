"""
ComfyUI-ReStartupFlags
Adds a top-bar button to toggle launch flags (e.g. --use-sage-attention)
and restart the server with the updated flags.
"""

import os
import sys
import logging

import nodes
from aiohttp import web
from server import PromptServer

# ── Attention methods (mutually exclusive) ───────────────────────
ATTENTION_FLAGS = [
    {
        "key": "--use-pytorch-cross-attention",
        "label": "PyTorch Cross Attention",
        "description": "Use PyTorch built-in cross attention",
    },
    {
        "key": "--use-sage-attention",
        "label": "Sage Attention",
        "description": "Use sage attention for faster inference",
    },
    {
        "key": "--use-flash-attention",
        "label": "Flash Attention",
        "description": "Use flash attention",
    },
]

# ── VRAM modes (mutually exclusive) ──────────────────────────────
VRAM_FLAGS = [
    {
        "key": "--highvram",
        "label": "High VRAM",
        "description": "Keep models in GPU memory instead of offloading",
    },
    {
        "key": "--lowvram",
        "label": "Low VRAM",
        "description": "Reduce VRAM usage at the cost of speed",
    },
    {
        "key": "--novram",
        "label": "No VRAM",
        "description": "When lowvram isn't enough",
    },
]

# ── Standalone toggle flags ──────────────────────────────────────
STANDALONE_FLAGS = [
    {
        "key": "--disable-xformers",
        "label": "Disable xformers",
        "description": "Disable xformers optimizations",
    },
    {
        "key": "--cache-none",
        "label": "Cache None",
        "description": "Reduced RAM/VRAM usage at the expense of executing every node for each run",
    },
    {
        "key": "--fast-disk",
        "label": "Fast Disk",
        "description": "Prefer disk-backed dynamic loading and offload over unpinned RAM",
    },
    {
        "key": "--disable-smart-memory",
        "label": "Disable Smart Memory",
        "description": "Aggressively offload to RAM instead of keeping models in VRAM",
    },
]

# ── --fast sub-options ───────────────────────────────────────────
FAST_OPTIONS = [
    {
        "key": "fp16_accumulation",
        "label": "FP16 Accumulation",
        "description": "Use fp16 accumulation for matrix ops",
    },
    {
        "key": "fp8_matrix_mult",
        "label": "FP8 Matrix Multiplication",
        "description": "Use fp8 for matrix multiplication",
    },
    {
        "key": "cublas_ops",
        "label": "cuBLAS Ops",
        "description": "Use cuBLAS operations",
    },
    {
        "key": "autotune",
        "label": "AutoTune",
        "description": "Enable autotuning optimizations",
    },
]

# All simple flag keys for stripping from argv
ALL_SIMPLE_KEYS = set(
    [f["key"] for f in ATTENTION_FLAGS]
    + [f["key"] for f in VRAM_FLAGS]
    + [f["key"] for f in STANDALONE_FLAGS]
)

# ── Register JS directory ─────────────────────────────────────────
_js_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "js")
if os.path.isdir(_js_dir):
    nodes.EXTENSION_WEB_DIRS["ComfyUI-ReStartupFlags"] = _js_dir
    PromptServer.instance.app.router.add_static(
        "/extensions/ComfyUI-ReStartupFlags/", _js_dir
    )
    logging.info(f"[LaunchFlags] Registered JS directory: {_js_dir}")
else:
    logging.warning(f"[LaunchFlags] JS directory not found: {_js_dir}")

NODE_CLASS_MAPPINGS = {}
__all__ = ["NODE_CLASS_MAPPINGS"]


# ── Helpers ───────────────────────────────────────────────────────
def _get_active_from_group(group):
    for f in group:
        if f["key"] in sys.argv:
            return f["key"]
    return None


def _get_active_standalone():
    return [f["key"] for f in STANDALONE_FLAGS if f["key"] in sys.argv]


def _get_listen_config():
    try:
        idx = sys.argv.index("--listen")
    except ValueError:
        return {"enabled": False, "address": ""}

    if idx + 1 < len(sys.argv) and not sys.argv[idx + 1].startswith("-"):
        return {"enabled": True, "address": sys.argv[idx + 1]}
    else:
        return {"enabled": True, "address": ""}


def _get_reserve_vram_config():
    try:
        idx = sys.argv.index("--reserve-vram")
    except ValueError:
        return {"enabled": False, "value": ""}

    if idx + 1 < len(sys.argv) and not sys.argv[idx + 1].startswith("-"):
        return {"enabled": True, "value": sys.argv[idx + 1]}
    else:
        return {"enabled": True, "value": ""}


def _get_fast_config():
    all_fast_keys = [f["key"] for f in FAST_OPTIONS]
    try:
        idx = sys.argv.index("--fast")
    except ValueError:
        return {"enabled": False, "all": False, "options": []}

    options = []
    for arg in sys.argv[idx + 1:]:
        if arg.startswith("-"):
            break
        if arg in all_fast_keys:
            options.append(arg)

    return {
        "enabled": True,
        "all": len(options) == 0,
        "options": options,
    }


# ── API routes ────────────────────────────────────────────────────
@PromptServer.instance.routes.get("/launch_flags/get")
async def get_flags(request):
    return web.json_response({
        "attention_flags": ATTENTION_FLAGS,
        "active_attention": _get_active_from_group(ATTENTION_FLAGS),
        "vram_flags": VRAM_FLAGS,
        "active_vram": _get_active_from_group(VRAM_FLAGS),
        "standalone_flags": STANDALONE_FLAGS,
        "active_standalone": _get_active_standalone(),
        "listen": _get_listen_config(),
        "reserve_vram": _get_reserve_vram_config(),
        "fast_options": FAST_OPTIONS,
        "active_fast": _get_fast_config(),
    })


@PromptServer.instance.routes.post("/launch_flags/set")
async def set_flags_and_restart(request):
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "Invalid JSON"}, status=400)

    attention = data.get("attention")
    vram = data.get("vram")
    standalone = set(data.get("standalone", []))
    listen_config = data.get("listen", {"enabled": False})
    reserve_vram_config = data.get("reserve_vram", {"enabled": False})
    fast_config = data.get("fast", {"enabled": False})

    # Build new argv: strip all known flags
    new_argv = []
    i = 0
    while i < len(sys.argv):
        arg = sys.argv[i]
        if arg in ALL_SIMPLE_KEYS:
            i += 1
            continue
        if arg == "--listen":
            i += 1
            if i < len(sys.argv) and not sys.argv[i].startswith("-"):
                i += 1
            continue
        if arg == "--reserve-vram":
            i += 1
            if i < len(sys.argv) and not sys.argv[i].startswith("-"):
                i += 1
            continue
        if arg == "--fast":
            i += 1
            while i < len(sys.argv) and not sys.argv[i].startswith("-"):
                i += 1
            continue
        new_argv.append(arg)
        i += 1

    # Add back selected flags (in source order)
    # --listen
    if listen_config.get("enabled"):
        new_argv.append("--listen")
        addr = listen_config.get("address", "").strip()
        if addr:
            new_argv.append(addr)

    # attention
    if attention:
        new_argv.append(attention)

    # standalone flags (order: disable-xformers, cache-none, fast-disk, disable-smart-memory)
    standalone_order = [f["key"] for f in STANDALONE_FLAGS]
    for key in standalone_order:
        if key in standalone:
            new_argv.append(key)

    # vram
    if vram:
        new_argv.append(vram)

    # --reserve-vram
    if reserve_vram_config.get("enabled"):
        val = reserve_vram_config.get("value", "").strip()
        if val:
            new_argv.append("--reserve-vram")
            new_argv.append(val)

    # --fast
    if fast_config.get("enabled"):
        new_argv.append("--fast")
        if not fast_config.get("all"):
            opts = sorted(fast_config.get("options", []))
            new_argv.extend(opts)

    # Respond before restarting
    response = web.json_response({"ok": True, "new_argv": new_argv})
    await response.prepare(request)
    await response.write_eof()

    logging.info(f"\n[LaunchFlags] Restarting with flags: {new_argv}\n")

    try:
        sys.stdout.close_log()
    except Exception:
        pass

    sys_argv = new_argv.copy()
    if '--windows-standalone-build' in sys_argv:
        sys_argv.remove('--windows-standalone-build')

    if sys_argv[0].endswith("__main__.py"):
        module_name = os.path.basename(os.path.dirname(sys_argv[0]))
        cmds = [sys.executable, '-m', module_name] + sys_argv[1:]
    elif sys.platform.startswith('win32'):
        cmds = ['"' + sys.executable + '"', '"' + sys_argv[0] + '"'] + sys_argv[1:]
    else:
        cmds = [sys.executable] + sys_argv

    print(f"[LaunchFlags] Command: {cmds}", flush=True)
    os.execv(sys.executable, cmds)

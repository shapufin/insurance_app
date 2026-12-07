import os
import platform

# On Windows, platform.machine() resolves through platform.uname(), which calls
# _win32_ver() and queries WMI. When WMI is wedged the call never returns, and
# argon2-cffi invokes platform.machine() on the first password hash, hanging any
# process that hashes passwords (runserver, pytest, scripts). The architecture
# is available from the environment without WMI, so use it directly.
if os.name == "nt":
    _arch = os.environ.get("PROCESSOR_ARCHITECTURE") or "AMD64"
    platform.machine = lambda: _arch  # type: ignore[assignment]

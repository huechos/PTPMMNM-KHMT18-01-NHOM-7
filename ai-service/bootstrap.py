"""Install the local Qwen runtime once, then start its loopback-only server."""
# Tự cài môi trường Python, dependencies và khởi động dịch vụ Qwen cục bộ một lần.

import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import traceback
import venv
from pathlib import Path


ROOT = Path(__file__).resolve().parent
RUNTIME = ROOT / ".runtime"
STATUS_PATH = Path(os.environ.get("OPENLIVE_QWEN_STATUS_FILE", RUNTIME / "status.json"))
REQUIREMENTS = ROOT / "requirements.txt"


def write_status(status, stage, message, error=None, **extra):
    STATUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "status": status,
        "stage": stage,
        "message": message,
        **extra,
    }
    if error:
        payload["error"] = error
    shutdown_token = os.environ.get("OPENLIVE_QWEN_SHUTDOWN_TOKEN")
    if shutdown_token:
        payload["shutdown_token"] = shutdown_token

    temporary_path = STATUS_PATH.with_suffix(".tmp")
    temporary_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    temporary_path.replace(STATUS_PATH)


def virtualenv_python():
    if os.name == "nt":
        return ROOT / ".venv" / "Scripts" / "python.exe"
    return ROOT / ".venv" / "bin" / "python"


def install_dependencies(python, log):
    has_nvidia = shutil.which("nvidia-smi") is not None
    install_key = f"{platform.system()}:{has_nvidia}".encode()
    requirements_hash = hashlib.sha256(REQUIREMENTS.read_bytes() + install_key).hexdigest()
    marker = RUNTIME / "requirements.sha256"
    if marker.is_file() and marker.read_text(encoding="ascii").strip() == requirements_hash:
        return

    write_status("installing", "dependencies", "Đang cài PyTorch và thư viện chạy Qwen…")
    if platform.system() in {"Windows", "Linux"} and has_nvidia:
        subprocess.run(
            [
                str(python), "-m", "pip", "install", "torch==2.10.0+cu128",
                "--extra-index-url", "https://download.pytorch.org/whl/cu128",
            ],
            cwd=ROOT,
            stdout=log,
            stderr=subprocess.STDOUT,
            check=True,
        )
        subprocess.run(
            [str(python), "-m", "pip", "install", "bitsandbytes>=0.49.0"],
            cwd=ROOT,
            stdout=log,
            stderr=subprocess.STDOUT,
            check=True,
        )
    elif platform.system() in {"Windows", "Linux"}:
        subprocess.run(
            [
                str(python), "-m", "pip", "install", "torch==2.10.0",
                "--index-url", "https://download.pytorch.org/whl/cpu",
            ],
            cwd=ROOT,
            stdout=log,
            stderr=subprocess.STDOUT,
            check=True,
        )
    else:
        subprocess.run(
            [str(python), "-m", "pip", "install", "torch==2.10.0"],
            cwd=ROOT,
            stdout=log,
            stderr=subprocess.STDOUT,
            check=True,
        )
    subprocess.run(
        [str(python), "-m", "pip", "install", "-r", str(REQUIREMENTS)],
        cwd=ROOT,
        stdout=log,
        stderr=subprocess.STDOUT,
        check=True,
    )
    marker.write_text(requirements_hash, encoding="ascii")


def main():
    if sys.version_info < (3, 10) or sys.version_info >= (3, 14):
        raise RuntimeError("Cài Python phiên bản 3.10, 3.11, 3.12 hoặc 3.13 rồi thử lại.")

    RUNTIME.mkdir(parents=True, exist_ok=True)
    log_path = RUNTIME / "setup.log"
    write_status("installing", "environment", "Đang chuẩn bị môi trường Python…")

    with log_path.open("a", encoding="utf-8") as log:
        environment = ROOT / ".venv"
        if not environment.is_dir():
            venv.EnvBuilder(with_pip=True).create(environment)
        python = virtualenv_python()
        install_dependencies(python, log)

        write_status("loading", "model", "Đang tải và nạp Qwen; lần đầu cần Internet và có thể mất nhiều phút…")
        service_environment = os.environ.copy()
        service_environment["OPENLIVE_QWEN_STATUS_FILE"] = str(STATUS_PATH)
        service_environment["PYTHONUTF8"] = "1"
        service_environment["PYTHONIOENCODING"] = "utf-8"
        command = [str(python), str(ROOT / "server.py")]
        creation_flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        process = subprocess.Popen(
            command,
            cwd=ROOT,
            env=service_environment,
            stdout=log,
            stderr=subprocess.STDOUT,
            creationflags=creation_flags,
            start_new_session=os.name != "nt",
        )
        write_status(
            "loading",
            "model",
            "Dịch vụ đã khởi động; đang tải/nạp model Qwen…",
            process_id=process.pid,
        )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        RUNTIME.mkdir(parents=True, exist_ok=True)
        with (RUNTIME / "setup.log").open("a", encoding="utf-8") as log:
            traceback.print_exception(type(error), error, error.__traceback__, file=log)
        write_status("error", "setup", "Không thể cài hoặc khởi động Qwen.", str(error))
        raise

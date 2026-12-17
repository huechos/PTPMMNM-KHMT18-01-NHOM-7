# Kiểm thử lựa chọn PyTorch CPU/GPU và ghi trạng thái cài đặt runtime Qwen.
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import bootstrap


class BootstrapTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary_directory.cleanup)
        self.root = Path(self.temporary_directory.name)
        self.runtime = self.root / ".runtime"
        self.runtime.mkdir()
        self.requirements = self.root / "requirements.txt"
        self.requirements.write_text("transformers==4.51.0\n", encoding="utf-8")
        self.runtime_patch = patch.object(bootstrap, "RUNTIME", self.runtime)
        self.requirements_patch = patch.object(bootstrap, "REQUIREMENTS", self.requirements)
        self.runtime_patch.start()
        self.requirements_patch.start()
        self.addCleanup(self.runtime_patch.stop)
        self.addCleanup(self.requirements_patch.stop)

    def test_selects_cpu_torch_without_nvidia(self):
        with (
            patch("bootstrap.platform.system", return_value="Linux"),
            patch("bootstrap.shutil.which", return_value=None),
            patch("bootstrap.subprocess.run") as run,
            (self.root / "setup.log").open("w", encoding="utf-8") as log,
        ):
            bootstrap.install_dependencies(Path("python"), log)

        commands = [call.args[0] for call in run.call_args_list]
        torch_install = next(command for command in commands if "torch==2.10.0" in command)
        self.assertIn("https://download.pytorch.org/whl/cpu", torch_install)
        self.assertFalse(any("bitsandbytes" in command for command in commands))

    def test_installs_quantized_gpu_support_when_nvidia_is_available(self):
        with (
            patch("bootstrap.platform.system", return_value="Windows"),
            patch("bootstrap.shutil.which", return_value="C:\\CUDA\\nvidia-smi.exe"),
            patch("bootstrap.subprocess.run") as run,
            (self.root / "setup.log").open("w", encoding="utf-8") as log,
        ):
            bootstrap.install_dependencies(Path("python"), log)

        commands = [call.args[0] for call in run.call_args_list]
        torch_install = next(command for command in commands if "torch==2.10.0+cu128" in command)
        self.assertIn("https://download.pytorch.org/whl/cu128", torch_install)
        self.assertTrue(any("bitsandbytes>=0.49.0" in command for command in commands))

    def test_records_private_shutdown_token_in_local_status_file(self):
        status_path = self.runtime / "status.json"
        with (
            patch.object(bootstrap, "STATUS_PATH", status_path),
            patch.dict("os.environ", {"OPENLIVE_QWEN_SHUTDOWN_TOKEN": "private-token"}),
        ):
            bootstrap.write_status("loading", "model", "Loading Qwen")

        self.assertEqual(json.loads(status_path.read_text(encoding="utf-8"))["shutdown_token"], "private-token")


if __name__ == "__main__":
    unittest.main()

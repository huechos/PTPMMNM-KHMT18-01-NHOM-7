# Kiểm thử endpoint health, classify và shutdown của dịch vụ Qwen.
import json
import threading
import unittest
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from unittest.mock import patch

import server


class QwenServiceTests(unittest.TestCase):
    def setUp(self):
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.httpd.server_port}"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=2)

    def test_health_identifies_the_bundled_qwen_service(self):
        with urlopen(f"{self.base_url}/api/health") as response:
            data = json.loads(response.read())
        self.assertEqual(data["service"], "openlive-qwen")
        self.assertEqual(data["model"], server.MODEL_IDS["qwen"])

    def test_classify_preserves_the_qwen_contract(self):
        expected = {
            "label": "safe",
            "reason": "Bình luận trung tính.",
            "evidence": [],
            "model": "qwen",
        }
        request = Request(
            f"{self.base_url}/api/classify",
            data=json.dumps({
                "model": "qwen",
                "text": "Xin chào mọi người",
                "sensitivity": "balanced",
            }).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with patch("server.classify", return_value=expected) as classify:
            with urlopen(request) as response:
                data = json.loads(response.read())
        self.assertEqual(data, expected)
        classify.assert_called_once_with("qwen", "Xin chào mọi người", "balanced")

    def test_rejects_non_qwen_models_without_loading_a_model(self):
        request = Request(
            f"{self.base_url}/api/classify",
            data=json.dumps({"model": "visobert", "text": "Xin chào"}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with patch("server.classify") as classify:
            with self.assertRaises(HTTPError) as error:
                urlopen(request)
        self.assertEqual(error.exception.code, 400)
        classify.assert_not_called()

    def test_rejects_shutdown_without_the_local_runtime_token(self):
        request = Request(f"{self.base_url}/api/shutdown", data=b"", method="POST")
        with patch.dict("os.environ", {"OPENLIVE_QWEN_SHUTDOWN_TOKEN": "secret"}):
            with self.assertRaises(HTTPError) as error:
                urlopen(request)
        self.assertEqual(error.exception.code, 403)


if __name__ == "__main__":
    unittest.main()

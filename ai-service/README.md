# Local Qwen service

The PHP backend calls this loopback-only service when a moderator enables Qwen.
The Vite development server starts it from the Studio settings page; no second
checkout, manual server terminal, model API key, or MySQL database is needed
for PHP file-backed demo mode.

## Requirements and first setup

- Python 3.10, 3.11, 3.12, or 3.13 available on `PATH`.
- Internet access the first time Qwen is enabled.
- Several GB of free disk space and about 16 GB of RAM recommended. A supported
  NVIDIA GPU can accelerate inference; CPU-only inference is slower.
- Node.js and PHP as described in the root and PHP READMEs.

Start the PHP API and React frontend as described in `../php/README.md`. In
Studio, enable **Dùng Qwen3 AI cho bình luận** and select **Lưu cấu hình**.
Vite runs `bootstrap.py`, creates `.venv/`, installs `requirements.txt`, and
starts `server.py`. The server downloads
[`vominhmanh/qwen3-4b-vihsd`](https://huggingface.co/vominhmanh/qwen3-4b-vihsd)
on first use and loads it locally. Later starts reuse the Hugging Face cache.
Studio reports installation/model-loading progress; comments remain pending
for human review if classification fails.

Turning Qwen off in Studio stops the local service and unloads the model from
memory. It does not remove Python dependencies or the model cache. Those
runtime files are ignored by Git.

The model weights are deliberately not committed to this repository. They are
large files hosted by Hugging Face and remain subject to the model's
Apache-2.0 license and model-card terms. The integrated classifier only
downloads Qwen; ViSoBERT is not required for this PHP moderation flow.

The service binds to `127.0.0.1:3001`, accepts only the local classifier
contract, and must not be exposed to a public network. The automatic
installer/process manager is for local Vite development, not production
deployment. For production, provision the Python environment and service
separately and set `QWEN_CLASSIFIER_URL` in the PHP process environment.

## Checks

Run the dependency-free service tests from this directory:

```powershell
python -m unittest -v
```

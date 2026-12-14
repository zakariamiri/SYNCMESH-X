# AI Service

The AI service provides audio transcription with Faster-Whisper and transcript summaries through Ollama. It exposes an HTTP API on port `8091` and is used by the meeting service.

## Requirements

- Python 3.10 or newer (the included Dockerfile uses Python 3.12)
- FFmpeg available on `PATH` for decoding audio files
- Ollama running locally or at a reachable URL if you need transcript summaries

Transcription downloads the configured Whisper model the first time the service starts. The default `base` model runs on CPU and is a reasonable starting point; larger models need more memory and take longer to load.

## Run on Windows (PowerShell)

From the `ai-service` directory:

```powershell
python -m venv .venv
```

If PowerShell permits virtual environment activation:

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 0.0.0.0 --port 8091
```

If activation is blocked by the PowerShell execution policy, use the virtual environment's Python directly instead:

```powershell
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app:app --host 0.0.0.0 --port 8091
```

This does not require `uv`. If you prefer `uv`, install it separately and use `uv run uvicorn app:app --host 0.0.0.0 --port 8091` from this directory after syncing/installing the requirements.

From the `ai-service` directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 0.0.0.0 --port 8091
```

Install FFmpeg using your operating system's package manager before processing audio.

## Ollama summaries (optional)

Install and start Ollama, then download the configured model. By default, the service expects Ollama at `http://localhost:11434` and model `qwen2.5:3b`:

```bash
ollama pull qwen2.5:3b
```

Set `OLLAMA_BASE_URL` and `OLLAMA_MODEL` in the service environment or its local `.env` file to use a different endpoint or model. Transcription can run without Ollama; summary requests cannot.

## Configuration

The service reads environment variables and loads a `.env` file from its working directory. Common optional settings are:

| Variable | Default | Purpose |
| --- | --- | --- |
| `WHISPER_MODEL` | `base` | Faster-Whisper model name, downloaded on first startup |
| `WHISPER_DEVICE` | `cpu` | Inference device, such as `cpu` or `cuda` |
| `WHISPER_COMPUTE_TYPE` | `int8` | Whisper compute precision |
| `WHISPER_CPU_THREADS` | `4` | CPU threads used by Whisper |
| `WHISPER_MAX_UPLOAD_MB` | `200` | Maximum audio upload size |
| `WHISPER_MAX_CONCURRENT` | `1` | Concurrent transcription jobs |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama API base URL |
| `OLLAMA_MODEL` | `qwen2.5:3b` | Model used for summaries |
| `OLLAMA_TIMEOUT_SECONDS` | `600` | Summary request timeout |
| `OLLAMA_NUM_CTX` | `8192` | Ollama context window |
| `OLLAMA_KEEP_ALIVE` | `30m` | Ollama model keep-alive duration |

Summary chunking and token limits can also be tuned with `SUMMARY_SINGLE_PASS_CHARS`, `SUMMARY_MAX_CHARS`, `SUMMARY_CHUNK_CHARS`, `SUMMARY_CHUNK_MAX_TOKENS`, and `SUMMARY_FINAL_MAX_TOKENS`. Defaults are set in `app.py`.

## Verify and API docs

When the server is running, open `http://localhost:8091/health`. The response reports the Whisper model and Ollama availability. `ollama_status` may be `unavailable` or `model_not_found` if Ollama is not running or the configured summary model has not been pulled; the transcription endpoint can still be used.

Interactive API documentation is available at `http://localhost:8091/docs`.

Main routes:

- `POST /v1/transcribe` — upload audio as multipart form data (`file`, required `job_id`, optional `language` of `en`, `fr`, `ar`, or `auto`).
- `POST /v1/summarize?job_id=...` — send JSON containing `transcript` and optional `output_language` (`auto`, `english`, `french`, or `arabic`).
- `POST /v1/cancel/{job_id}` — cancel an active transcription or summary job.


## Meeting service connection

Set `WHISPER_SERVICE_URL=http://localhost:8091` for the meeting service when both services run on the host. If the meeting service runs in a container, set the URL to a network reachable from that container. Restart the meeting service after changing the setting.

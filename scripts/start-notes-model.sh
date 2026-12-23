#!/usr/bin/env bash
set -euo pipefail

runtime_url=https://github.com/ggml-org/llama.cpp/releases/download/b13638/llama-b13638-bin-ubuntu-x64.tar.gz
runtime_sha256=62c807f09f4450e346cbd288115e13950ff49f4ff8ad6bf86650ed4eb7aa09e4
model_url=${MODEL_URL:-https://huggingface.co/unsloth/gemma-4-12b-it-GGUF/resolve/fc034cfff751157913579611efad8462ac1be606/gemma-4-12b-it-Q4_K_M.gguf}
model_sha256=${MODEL_SHA256:-0a270ec9fe6b34f4a0d33992b6135117b484ebc4766ab76b51d4ae8c457e4c42}
address=127.0.0.1
port=8080
work=${RUNNER_TEMP:?}/notes-model

mkdir -p "$work/runtime"
fetch() {
  curl --proto '=https' --fail --silent --show-error --location --retry 5 --retry-all-errors --output "$work/$2" "$1"
  echo "$3  $work/$2" | sha256sum --check --quiet
}
fetch "$runtime_url" runtime.tar.gz "$runtime_sha256"
fetch "$model_url" model.gguf "$model_sha256"
tar -xzf "$work/runtime.tar.gz" -C "$work/runtime"
server=$(find "$work/runtime" -name llama-server -type f)

nohup "$server" --model "$work/model.gguf" --host "$address" --port "$port" --ctx-size 20480 --parallel 1 --threads "$(nproc)" --jinja --no-webui > "$work/server.log" 2>&1 &
pid=$!
for _ in $(seq 180); do
  if curl --fail --silent "http://$address:$port/health" > /dev/null; then
    echo "NOTES_MODEL_URL=http://$address:$port" >> "$GITHUB_ENV"
    exit 0
  fi
  kill -0 "$pid" 2>/dev/null || break
  sleep 1
done
tail -n 30 "$work/server.log"
exit 1

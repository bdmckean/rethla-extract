#!/usr/bin/env bash
# Benchmark server-side transcription (WhisperX, CPU) on Hetzner CCX servers.
# For each server type: create server -> install deps -> run `transcript` -> fetch timings -> DELETE server.
# The server is always deleted on exit (trap), including on failure/Ctrl-C.
#
# Usage:
#   HF_TOKEN=hf_xxx ./benchmark/hetzner-ccx-bench.sh --yes [--types "ccx33 ccx43"] [--audio path.wav]
#                                                        [--model large-v3] [--compute-type int8] [--location fsn1]
# Requires: hcloud (active context or HCLOUD_TOKEN), jq, ssh, rsync, an SSH key uploaded to the Hetzner project.
set -euo pipefail

TYPES="ccx33"
AUDIO="prototype/browser-poc/merche10.wav"
MODEL="large-v3"
COMPUTE=""
LOCATION="fsn1"
SSH_KEY_NAME=""
YES=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --types) TYPES="$2"; shift 2;;
    --audio) AUDIO="$2"; shift 2;;
    --model) MODEL="$2"; shift 2;;
    --compute-type) COMPUTE="$2"; shift 2;;
    --location) LOCATION="$2"; shift 2;;
    --ssh-key) SSH_KEY_NAME="$2"; shift 2;;
    --yes) YES=1; shift;;
    *) echo "unknown arg $1" >&2; exit 2;;
  esac
done

REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
[[ -n "${HF_TOKEN:-}" ]] || { echo "HF_TOKEN required (pyannote access)" >&2; exit 2; }
[[ -f "$AUDIO" ]] || { echo "audio not found: $AUDIO" >&2; exit 2; }
hcloud server list >/dev/null || { echo "hcloud has no usable context/token" >&2; exit 2; }
[[ -n "$SSH_KEY_NAME" ]] || SSH_KEY_NAME="$(hcloud ssh-key list -o noheader -o columns=name | head -1)"
[[ -n "$SSH_KEY_NAME" ]] || { echo "no SSH key in Hetzner project; pass --ssh-key" >&2; exit 2; }

OUT="$REPO/benchmark/results"; mkdir -p "$OUT"
SUMMARY="$OUT/summary.csv"
[[ -f "$SUMMARY" ]] || echo "utc,server_type,vcpu,ram_gb,eur_per_hour,model,compute_type,audio_min,transcribe_sec,align_sec,diarize_sec,pipeline_total_sec,rtf,eur_per_audio_hour" > "$SUMMARY"

echo "Plan: types=[$TYPES] model=$MODEL compute=${COMPUTE:-default} audio=$AUDIO location=$LOCATION ssh-key=$SSH_KEY_NAME"
echo "Each server bills hourly from creation until deleted (script deletes it when done)."
if [[ $YES -ne 1 ]]; then
  echo "Re-run with --yes to create billable servers." >&2; exit 1
fi

SERVER=""
cleanup() {
  if [[ -n "$SERVER" ]]; then
    echo "Deleting server $SERVER ..."
    hcloud server delete "$SERVER" || echo "!! FAILED to delete $SERVER - delete it manually to stop billing" >&2
    SERVER=""
  fi
}
trap cleanup EXIT INT TERM

for T in $TYPES; do
  INFO="$(hcloud server-type describe "$T" -o json)"
  VCPU="$(jq -r .cores <<<"$INFO")"; RAM="$(jq -r .memory <<<"$INFO")"
  PRICE="$(jq -r --arg l "$LOCATION" '.prices[] | select(.location==$l) | .price_hourly.gross' <<<"$INFO")"
  echo "=== $T: ${VCPU} vCPU, ${RAM} GB, ${PRICE} EUR/h (gross) ==="

  SERVER="bench-$T-$(date +%s)"
  hcloud server create --name "$SERVER" --type "$T" --image ubuntu-24.04 --location "$LOCATION" --ssh-key "$SSH_KEY_NAME" >/dev/null
  IP="$(hcloud server ip "$SERVER")"
  ssh-keygen -R "$IP" &>/dev/null || true

  # pace polling (>=15s) so we do not trip SSH rate limits
  for i in $(seq 1 20); do
    sleep 15
    ssh -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new -o BatchMode=yes root@"$IP" true 2>/dev/null && break
    [[ $i -eq 20 ]] && { echo "ssh never came up" >&2; exit 1; }
  done

  # one session to install; separate rsync for files
  ssh -o ConnectTimeout=10 root@"$IP" bash -s <<'REMOTE'
set -e
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get install -y -qq ffmpeg rsync curl >/dev/null
curl -LsSf https://astral.sh/uv/install.sh | sh >/dev/null
mkdir -p /work/data/out
REMOTE
  rsync -az --exclude .venv --exclude __pycache__ --exclude data -e "ssh -o ConnectTimeout=10" backend/ root@"$IP":/work/backend/
  rsync -az -e "ssh -o ConnectTimeout=10" "$AUDIO" root@"$IP":/work/data/audio.wav

  START=$(date +%s)
  ssh -o ConnectTimeout=10 root@"$IP" bash -s <<REMOTE
set -e
export PATH="\$HOME/.local/bin:\$PATH" HF_TOKEN="$HF_TOKEN"
cd /work/backend
uv sync -q
uv run transcript ../data/audio.wav ../data/out -m "$MODEL" ${COMPUTE:+--compute-type $COMPUTE} --timings-log ../data/out/timings.csv
REMOTE
  END=$(date +%s)
  rsync -az -e "ssh -o ConnectTimeout=10" root@"$IP":/work/data/out/ "$OUT/$T/"

  # header: utc_iso,mode,input_audio,audio_duration_min,device,model,whisper_load_sec,transcribe_sec,align_sec,diarize_sec,assign_sec,pipeline_total_sec,...
  ROW="$(tail -1 "$OUT/$T/timings.csv")"
  IFS=, read -r UTC _ _ AMIN _ _ _ TR AL DI _ TOT _ <<<"$ROW"
  RTF="$(python3 -c "print(round($TOT/($AMIN*60),2))")"
  COST="$(python3 -c "print(round($PRICE*($TOT/3600)/($AMIN/60),3))")"
  echo "$UTC,$T,$VCPU,$RAM,$PRICE,$MODEL,${COMPUTE:-default},$AMIN,$TR,$AL,$DI,$TOT,$RTF,$COST" >> "$SUMMARY"
  echo "RESULT $T: pipeline ${TOT}s for ${AMIN} min audio (RTF $RTF), ~EUR $COST per audio hour (compute only; wall incl. setup $((END-START))s)"
  cleanup
done
echo "Done. Summary: $SUMMARY"

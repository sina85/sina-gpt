# SmolLM3-3B-Base — Project Notes

Local project scaffold for the **SmolLM3-3B base model**, downloaded for inspection and as
the foundation model for the continued-pretrain + full-SFT plan.

---

## (a) Exact architecture dims — read from downloaded `config.json`

Source: `SmolLM3-3B-Base/config.json` (`"architectures": ["SmolLM3ForCausalLM"]`, `model_type: "smollm3"`).

| Field | Value | Notes |
|---|---|---|
| `num_hidden_layers` | **36** | decoder-only transformer blocks |
| `hidden_size` | **2048** | model dim |
| `num_attention_heads` | **16** | → `head_dim = 2048 / 16 = 128` |
| `num_key_value_heads` | **4** | **GQA**: 16 query heads / 4 KV heads = **4 query heads per KV group** |
| `intermediate_size` | **11008** | SwiGLU MLP (`hidden_act: "silu"`) |
| `vocab_size` | **128256** | tokenizer base vocab 128000 + special tokens |
| `max_position_embeddings` | **65536** | trained at 64k; up to 128k/256k via YaRN (`rope_scaling` currently `null`) |
| `rope_theta` | **5000000.0** | 5e6 |
| `tie_word_embeddings` | **true** | input embedding & LM head are tied |
| `no_rope_layer_interval` | **4** | **NoPE** every 4th layer (see below) |
| `no_rope_layers` (derived) | `[1,1,1,0, 1,1,1,0, ...]` | `1 = RoPE`, `0 = NoPE`; formula `int((i+1) % 4 != 0)` |
| `layer_types` (derived) | all `"full_attention"` | `use_sliding_window: false`, `sliding_window: null` |
| `rms_norm_eps` | 1e-06 | |
| `attention_bias` | false | |
| `attention_dropout` | 0.0 | |
| `hidden_act` | silu | SwiGLU |
| `torch_dtype` | bfloat16 | |
| `pretraining_tp` | 2 | |
| `bos_token_id` | null (config) / **128000** (generation_config) | |
| `eos_token_id` | **128001** | |
| `pad_token_id` | **128004** | |
| `transformers_version` (stamped in config) | 4.53.0.dev0 | model authored on the 4.53 dev line |

### NoPE / no_rope layers (the distinctive SmolLM3 detail)
SmolLM3 mixes **RoPE** and **NoPE** (no positional embedding) attention layers.
With `no_rope_layer_interval = 4` and 36 layers, a layer is **NoPE** when `(layer_idx + 1) % 4 == 0`:

- **NoPE (no rotary) layer indices (0-based):** `[3, 7, 11, 15, 19, 23, 27, 31, 35]` → **9 NoPE layers**
- **RoPE layers:** the other **27 layers**

(Confirmed both by the derivation and by loading the model via `transformers.AutoConfig`, which
materializes `no_rope_layers = [1,1,1,0, 1,1,1,0, ...]`.) There is **no sliding-window attention**
active — every layer resolves to `"full_attention"`.

### Tokenizer
- Files: `tokenizer.json` (17.2 MB), `tokenizer_config.json`, `special_tokens_map.json`.
- Loads as a fast tokenizer (`vocab_size = 128000`, `len(tokenizer) = 128256` incl. special tokens).
- **No custom Python tokenizer class** ships in the transformers `smollm3` package (only
  `configuration_smollm3.py`, `modeling_smollm3.py`, `modular_smollm3.py`) — it uses the standard
  fast `tokenizer.json`, so there was no `tokenization_smollm3.py` to copy.

---

## (b) Provenance

- **Repo id:** `HuggingFaceTB/SmolLM3-3B-Base` (Hugging Face Hub, public — no auth required).
- **Variant:** **BASE** model (after pretraining, *not* the instruct/chat model).
  The instruct variant is the separate repo `HuggingFaceTB/SmolLM3-3B`.
- **License:** **Apache-2.0**.
- **Pretraining:** decoder-only transformer using **GQA + NoPE**, pretrained on **11.2T tokens**
  with a staged curriculum (web, code, math, reasoning). Long context: trained at 64k, up to 128k
  via YaRN. 6 primary languages (en, fr, es, it, pt, zh) + additional ar/ru data.
- Downloaded via `huggingface_hub.snapshot_download` (Xet-backed transfer).

---

## (c) Where the weights and source live

```
/Users/cena/self/sina-SmolLM3-3B/
├── NOTES.md                      # this file
├── SmolLM3-3B-Base/              # full HF model snapshot (BASE)
│   ├── config.json
│   ├── generation_config.json
│   ├── model-00001-of-00002.safetensors   (~4.97 GB)
│   ├── model-00002-of-00002.safetensors   (~1.18 GB)
│   ├── model.safetensors.index.json        (weight map; total_size 6,150,197,248 B)
│   ├── tokenizer.json / tokenizer_config.json / special_tokens_map.json
│   ├── README.md
│   └── notebook.ipynb
└── source/                       # SmolLM3 architecture source (copied from installed transformers)
    ├── __init__.py               # module public API (lazy import structure)
    ├── configuration_smollm3.py
    ├── modeling_smollm3.py
    └── modular_smollm3.py
```

- **Weights:** `SmolLM3-3B-Base/` — 2 safetensors shards, **6,150,235,008 bytes total (~6.15 GB)**
  of real tensor data (verified full download, not LFS pointers; 326/326 tensors open & match the
  index weight-map). The `onnx/` inference exports offered by the repo were **intentionally skipped**
  (optional, not needed for training).
- **Architecture source:** `source/` — copied verbatim from the installed
  `transformers` package (`transformers/models/smollm3/`) so the SmolLM3 modeling/config code can be
  read directly. `modular_smollm3.py` is the modular definition SmolLM3 was authored from;
  `modeling_smollm3.py` is the expanded runtime module.

Environment used: venv `/Users/cena/self/.venv` (Python 3.14, torch 2.11.0), **transformers 5.13.0**
(≥ 4.53 requirement satisfied; native `transformers/models/smollm3/` present).

---

## (d) Role in the plan

This SmolLM3-3B **Base** checkpoint **replaces the nanochat base model** as the foundation for the
**continued-pretrain + full-SFT** plan. All subsequent continued-pretraining and full supervised
fine-tuning should start from these weights (`HuggingFaceTB/SmolLM3-3B-Base`), using the copied
architecture source in `source/` as the reference implementation.

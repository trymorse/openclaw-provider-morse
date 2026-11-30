# OpenClaw Morse Provider

Morse-maintained provider plugin for OpenClaw. It connects OpenClaw to [Morse](https://trymorse.ai/inference), a private, OpenAI-compatible inference API for open-weight models (DeepSeek, GLM, Kimi, Qwen, MiniMax, Gemma and more), and supports live model discovery.

## Install

Requires OpenClaw `2026.8.1` or newer. Older hosts cannot load this package; run `openclaw update` first.

```bash
openclaw plugins install @trymorse/openclaw-provider
openclaw gateway restart
```

Create an API key at [console.trymorse.ai](https://console.trymorse.ai), then pick **Morse API key** during onboarding or export it before starting OpenClaw:

```bash
openclaw onboard --auth-choice morse-api-key
# or
export MORSE_API_KEY="<MORSE_API_KEY>"
```

## Models

`morse/deepseek/deepseek-v4.1-flash` is the default model (1M context, tools, reasoning, image input). The plugin ships these models as an offline fallback and refreshes the full list from `https://inference.trymorse.ai/v1/models` once a key is set:

| Model ref                                         | Input       | Context | Reasoning |
| ------------------------------------------------- | ----------- | ------: | --------- |
| `morse/deepseek/deepseek-v4.1-flash`              | text, image |      1M | yes       |
| `morse/z-ai/glm-5.3`                              | text        |      1M | yes       |
| `morse/z-ai/glm-5.3-flash`                        | text, image |      1M | yes       |
| `morse/moonshotai/kimi-k3.1-pro`                  | text, image |      1M | yes       |
| `morse/deepseek/deepseek-v4-pro-0813`             | text        |      1M | yes       |
| `morse/qwen/qwen3.8-27b`                          | text        |    262k | yes       |
| `morse/qwen/qwen3.6-35b-a3b`                      | text        |    262k | no        |
| `morse/qwen/qwen3-coder`                          | text        |    262k | no        |
| `morse/minimax/minimax-m3.1-flash`                | text, image |      1M | yes       |
| `morse/xiaomi/mimo-v2.6-flash`                    | text, image |      1M | yes       |
| `morse/openai/gpt-oss-120b`                       | text        |    131k | yes       |
| `morse/google/gemma-4-31b-it`                     | text, image |    262k | yes       |
| `morse/deepseek-ai/deepseek-v4.1-flash-uncensored` | text, image |      1M | yes       |

All bundled models support tool calling. OpenClaw's thinking levels go out as `reasoning_effort`, limited to the levels each model accepts. Prices come from Morse's model list; see [trymorse.ai/inference/models](https://trymorse.ai/inference/models). Any other model id from the list also works as `morse/<model id>`.

See [the Morse API docs](https://trymorse.ai/inference/docs) for authentication, billing and the full model list.

## Development

Requirements:

- Node.js supported by the current OpenClaw release
- npm

Install dependencies, build the compiled plugin, and run unit tests:

```bash
npm install
npm run build
npm test
```

Inspect the package contents before publishing:

```bash
npm pack --dry-run
```

Live tests require a valid Morse API key and explicit opt-in:

```bash
MORSE_LIVE_TEST=1 MORSE_API_KEY=... npm run test:live
```

## Maintenance

Maintained by Morse. Issues and pull requests are tracked in this repository.

## License

MIT

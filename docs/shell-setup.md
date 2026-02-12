# Shell Setup

After installation, add nvmx to your shell configuration.

## Bash

Add to `~/.bashrc`:

```bash
export NVMX_HOME="$HOME/.nvmx"
export PATH="$NVMX_HOME/bin:$PATH"
eval "$(nvmx shell)"
```

For completions, add:

```bash
eval "$(nvmx completion bash)"
```

## Zsh

Add to `~/.zshrc`:

```zsh
export NVMX_HOME="$HOME/.nvmx"
export PATH="$NVMX_HOME/bin:$PATH"
eval "$(nvmx shell)"
```

For completions:

```zsh
eval "$(nvmx completion zsh)"
```

## Fish

`nvmx shell` currently emits POSIX shell code, so auto-switch integration is supported for Bash and Zsh only.
In Fish, commands like `install`, `list`, and `ls-remote` work as usual, but `nvmx use` shell integration is not first-class yet.

You can still load completions:

```fish
nvmx completion fish | source
```

## Verifying Installation

After restarting your shell:

```bash
nvmx --version
nvmx ls-remote | head -10
```

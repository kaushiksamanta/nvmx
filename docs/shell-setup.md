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

Add to `~/.config/fish/config.fish`:

```fish
set -gx NVMX_HOME $HOME/.nvmx
set -gx PATH $NVMX_HOME/bin $PATH
function nvmx
  if test "$argv[1]" = "use"
    command nvmx $argv | source
  else
    command nvmx $argv
  end
end
```

For completions:

```fish
nvmx completion fish | source
```

## Verifying Installation

After restarting your shell:

```bash
nvmx --version
nvmx ls-remote | head -10
```

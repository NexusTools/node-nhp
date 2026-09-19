# NHP Documentation

NHP compiles HTML-oriented templates into asynchronous Node.js render functions. Templates combine standard HTML, promise-aware JavaScript expressions in moustaches, and processing-instruction directives for state, control flow, includes, and iteration.

## Guides

- [Getting started](getting-started.md) covers installation and the smallest useful render flow.
- [Template language](template-language.md) is the syntax reference for expressions and directives.
- [API reference](api.md) documents `NHP`, `Template`, options, resolvers, and processors.
- [Command line](cli.md) documents the `nhp` binary for build scripts.

## Requirements

NHP requires Node.js 20.19.0 or newer.

## Safety

Template expressions and directive arguments are executed as JavaScript. Treat templates as trusted application code; do not render templates supplied by untrusted users.
[![Package Version](https://img.shields.io/npm/v/nhp.svg)](https://www.npmjs.org/package/nhp) [![Build Status](https://travis-ci.org/NexusTools/node-nhp.svg)](https://travis-ci.org/NexusTools/node-nhp) [![Coverage Status](https://img.shields.io/coveralls/NexusTools/node-nhp.svg)](https://coveralls.io/r/NexusTools/node-nhp) [![Apache License 2.0](http://img.shields.io/hexpm/l/plug.svg)](http://www.apache.org/licenses/LICENSE-2.0.html) [![Donate to NexusTools](https://img.shields.io/badge/donate-nexustools-yellow.svg?longCache=true)](https://nexustools.com/donate/?p=NHP)

node-nhp
--------
node-nhp is an HTML templating language that uses a variant of moustache syntax and processing-instruction tags for control flow and operations.
Templates compile to async JavaScript functions, so expressions, directives, resolvers, and loops can await promises.

documentation
-------------
- [Getting started](docs/getting-started.md): installation, rendering, and Express integration.
- [Template language](docs/template-language.md): promise-aware expressions, directives, includes, loops, and resolvers.
- [API reference](docs/api.md): the `NHP` and `Template` APIs, options, and lifecycle.
- [Command line](docs/cli.md): compiling `.nhp` files from a package script or terminal.

command line
------------
Projects that depend on `nhp` can compile templates to HTML with `nhp <input.nhp> [output.html]` or to standalone JavaScript Node.js modules with `nhp -j <input.nhp> [output.js]` (`--js` / `--module`). When no output path is given, the command writes a file alongside the input. See [Command line documentation](docs/cli.md) for details.

legal
-----
node-nhp is licensed under [Apache License 2.0](LICENSE.md)

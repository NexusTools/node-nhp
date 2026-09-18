/// <reference types="node" />

import log = require("nulllogger");
import htmlparser2 = require("htmlparser2");
import chokidar = require("chokidar");
import events = require("events");
import { Writable } from "stream";
import crypto = require('crypto');
import async = require("async");
import path = require("path");
import _ = require("lodash");
import fs = require("fs");

const logger = new log("nhp");

var IGNORED_KEYWORDS = ['__updateVars', 'JSON', 'Array', 'Date', "abstract", "arguments", "boolean", "break", "byte", "case", "catch", "char", "class", "const", "continue", "debugger", "default", "delete", "do", "double", "else", "enum", "eval", "export", "extends", "false", "final", "finally", "float", "for", "function", "goto", "if", "implements", "import", "in", "instanceof", "int", "interface", "let", "long", "native", "new", "null", "package", "private", "protected", "public", "return", "short", "static", "super", "switch", "synchronized", "this", "throw", "throws", "transient", "true", "try", "typeof", "var", "void", "volatile", "while", "with", "yield", "__next", "vmc", "env"];

import {NHP} from "./NHP";
import {Compiler} from "./Compiler";

const readSourceFiles = process.env.NHP_READ_SOURCE;
const writeSourceFiles = process.env.NHP_WRITE_SOURCE;

class BufferedWritable extends Writable {
    buffer = "";
    _write(chunk: any, encoding: string, callback: Function) {
        this.buffer += chunk.toString("utf8");
        callback();
    }
}
export class Template extends events.EventEmitter {
    private static echoElements = /(title|body|error)/;
    private static rawElements = /(textarea|script|style|pre)/;
    private static $break = new Object();

    private _nhp: NHP;
    private _source!: string;
    private _compiledSource!: string;
    private _compiledVariables!: string[];
    private _compiledScript!: any;
    private _dirname: string;
    private _filename: string;
    private _compiler?: Compiler;
    private _fswatcher?: chokidar.FSWatcher;
    readonly variables!: string[];
    private _cache: {
        [index: string]: string
    } = {};

    public static fromCompiled(filename: string, compiledScript: any, variables: string[] = [], nhp?: NHP) {
        return new Template(filename, nhp || new NHP(undefined, undefined), false, compiledScript, variables);
    }

    constructor(filename: string, nhp: NHP, mutable = true, compiledScript?: any, variables?: string[]) {
        super();

        this._nhp = nhp;
        this._filename = filename;
        this._dirname = path.dirname(filename);

        this.addListener("error", function(err: Error) {
            logger.warn(err);
        });

        if (compiledScript) {
            this._compiledScript = compiledScript;
            (this as any).variables = variables || [];
            return;
        }

        if (mutable) {
            const fswatcher = this._fswatcher = chokidar.watch(this._filename, {
                awaitWriteFinish: {
                    stabilityThreshold: 400,
                    pollInterval: 2000
                }
            });
            fswatcher.on("change", () => this.compile());
        }

        this.compile();
    }

    /**
     * Render this template and return HTML.
     *
     * @param locals The locals to use for rendering
     * @param cb The callback
     */
    public render(locals: any): Promise<string>;
    public render(locals: any, cb: (err?: Error, html?: string) => void): void;
    public render(locals: any, cb?: (err?: Error, html?: string) => void): Promise<string> | void {
        if (typeof cb !== "function") {
            return new Promise<string>((resolve, reject) => {
                this.render(locals, (err, html) => {
                    if (err)
                        reject(err);
                    else
                        resolve(html!);
                });
            });
        }
        const bufferedWritable = new BufferedWritable();
//        if(locals && locals.cache) {
//            var cache;
//            if(locals.cache === true)
//                locals.cache = crypto.createHash('md5').update(JSON.stringify(locals)).digest("hex");
//            if(cache = this._cache[locals.cache])
//                return cb(undefined, cache);
//        }
        this.renderToStream(locals, bufferedWritable, function(err?: Error) {
            if(err)
                cb(err);
            else
                cb(undefined, bufferedWritable.buffer);
        });
    }

    /**
     * Render this template to a stream.
     *
     * @param locals The locals to use for rendering
     * @param stream The target stream
     * @param cb The callback
     */
    public renderToStream(locals: any, stream: NodeJS.WritableStream): Promise<void>;
    public renderToStream(locals: any, stream: NodeJS.WritableStream, cb: (err?: Error) => void): void;
    public renderToStream(locals: any, stream: NodeJS.WritableStream, cb?: (err?: Error) => void): Promise<void> | void {
        if (typeof cb !== "function") {
            return new Promise<void>((resolve, reject) => {
                this.renderToStream(locals, stream, (err) => {
                    if (err)
                        reject(err);
                    else
                        resolve();
                });
            });
        }
        if (this.isCompiled())
            this.run(locals, stream, cb);
        else {
            var onCompiled: Function, onError: Function;
            this.on("compiled", onCompiled = () => {
                this.removeListener("compiled", onCompiled as any);
                this.removeListener("error", onError as any);
                this.run(locals, stream, cb);
            });
            this.on("error", onError = (err: Error) => {
                this.removeListener("compiled", onCompiled as any);
                this.removeListener("error", onError as any);
                cb(err);
            });
        }
    }

    public static encodeHTML(html: string, attr: boolean = false) {
        html = html.replace(/</g, "&lt;");
        html = html.replace(/>/g, "&gt;");
        if (attr)
            return html.replace(/"/g, "&quot;");
        return html;
    }

    /**
     * Get the last successfully generated JavaScript source for this template.
     *
     * @returns The source, or undefined if not compiled yet or an error occured.
     */
    public getSource() {
        return this._source;
    }

    /**
     * Get the last successfully compiled JavaScript executable function source for this template.
     *
     * @returns The compiled function source, or undefined if not compiled yet.
     */
    public getCompiledSource() {
        return this._compiledSource;
    }

    /**
     * Generate a Node.js JavaScript module string for this template.
     *
     * The generated module is self-contained: `render`/`renderToStream` build their
     * own minimal vmc from `locals` and never require "nhp". Only `createTemplate`,
     * `__include` (for dynamic includes only, static includes are inlined at compile
     * time) and `__resolver` need a real NHP instance, and they lazily `require("nhp")`
     * only when actually invoked and no `options.nhp` was already supplied.
     *
     * @returns The module source code.
     */
    public generateModule(): string {
        const compiledSource = this._compiledSource || this._source;
        if (!compiledSource) {
            throw new Error("Template is not compiled yet");
        }
        const variablesJson = JSON.stringify(this.variables || []);
        return `"use strict";
const path = require("path");

const compiledScript = ${compiledSource};
const variables = ${variablesJson};

function encodeHTML(html, attr) {
    html = "" + html;
    html = html.replace(/</g, "&lt;");
    html = html.replace(/>/g, "&gt;");
    if (attr)
        html = html.replace(/"/g, "&quot;");
    return html;
}

// Minimal stand-in for async.series, no external dependency required.
function runSeries(tasks, done) {
    var index = 0;
    function next(err) {
        if (err)
            return done(err);
        if (index >= tasks.length)
            return done();
        var task = tasks[index++];
        try {
            task(next);
        } catch (e) {
            done(e);
        }
    }
    next();
}

// Minimal stand-in for async.eachSeries, no external dependency required.
function runEach(eachOf, iterator, callback) {
    var entries;
    if (Array.isArray(eachOf))
        entries = eachOf.slice();
    else if (eachOf && typeof eachOf === "object")
        entries = Object.keys(eachOf).map(function (key) { return { key: key, value: eachOf[key] }; });
    else
        return callback();
    var index = 0, calls = 0;
    function next(err) {
        if (err)
            return callback(err);
        if (index >= entries.length)
            return callback();
        var entry = entries[index++];
        if (!(calls++ % 50))
            process.nextTick(function () { iterator(entry, next); });
        else
            iterator(entry, next);
    }
    next();
}

// Only reached for dynamic (non-literal) includes; static includes are inlined at compile time.
function includeTemplate(vmc, file, callback, root) {
    if (!vmc.__nhp) {
        const NHP = require("nhp");
        vmc.__nhp = new NHP();
    }
    var template = vmc.__nhp.template(path.resolve(root || vmc.__dirname, file));
    var cb = function (err) {
        if (err)
            vmc.__out.write(vmc.__error(err));
        callback();
    };
    var compiled = template._compiledScript;
    if (compiled)
        compiled(vmc, cb);
    else {
        var onCompiled, onError;
        template.once("compiled", onCompiled = function () {
            template.removeListener("error", onError);
            if (template._compiledScript)
                template._compiledScript(vmc, cb);
            else
                cb(new Error("Template compiled emitted, but implementation is missing"));
        });
        template.once("error", onError = function (err) {
            template.removeListener("compiled", onCompiled);
            cb(err);
        });
    }
}

// Resolvers are registered per-NHP-instance, so this always needs one.
function resolveNamed(vmc, name, callback) {
    if (!vmc.__nhp) {
        const NHP = require("nhp");
        vmc.__nhp = new NHP();
    }
    vmc.__nhp.resolver(name)(callback);
}

function createVmc(locals, out, options) {
    var vmc = {};
    if (options && options.nhp) {
        Object.assign(vmc, options.nhp.constants);
        vmc.__nhp = options.nhp;
    }
    vmc.env = {};
    vmc.__out = out;
    vmc.__ = function (text) { return text; };
    vmc.__dirname = __dirname;
    vmc.__filename = __filename;
    vmc.__series = runSeries;
    vmc.__each = runEach;
    vmc.__add = function (to, what) {
        var arr = vmc.env[to];
        if (!Array.isArray(arr))
            vmc.env[to] = arr = [];
        arr.push(what);
    };
    vmc.__set = function (what, to) {
        vmc.env[what] = to;
    };
    vmc.__map = function (what, at, to) {
        var map = vmc.env[what];
        if (!map || typeof map !== "object")
            vmc.env[what] = map = {};
        map[at] = to;
    };
    vmc.__get = function (what) {
        return vmc.env[what];
    };
    vmc.__error = function (err, attr, triple) {
        err = "" + err;
        if (attr) {
            if (triple)
                return encodeURIComponent(err).replace("%20", "+");
            return encodeHTML(err, true);
        }
        return "<error>" + encodeHTML(err) + "</error>";
    };
    vmc.__encode = encodeHTML;
    vmc.__string = function (data, attr, triple) {
        data = "" + data;
        if (attr) {
            if (triple)
                return encodeURIComponent(data).replace("%20", "+");
            return encodeHTML(data, true);
        } else if (triple)
            return data;
        return encodeHTML(data);
    };
    vmc.__include = function (file, next, root) {
        includeTemplate(vmc, file, next, root);
    };
    vmc.__resolver = function (name, callback) {
        resolveNamed(vmc, name, callback);
    };
    Object.assign(vmc, locals);
    return vmc;
}

function createTemplate(nhp, options) {
    if (!nhp) {
        const NHP = require("nhp");
        nhp = new NHP(undefined, options);
    }
    return nhp.constructor.Template.fromCompiled(__filename, compiledScript, variables, nhp);
}

function render(locals, options, callback) {
    if (typeof locals === "function") {
        callback = locals;
        locals = {};
        options = undefined;
    } else if (typeof options === "function") {
        callback = options;
        options = undefined;
    }
    locals = locals || {};
    if (typeof callback !== "function") {
        return new Promise(function (resolve, reject) {
            render(locals, options, function (err, html) {
                if (err)
                    reject(err);
                else
                    resolve(html);
            });
        });
    }
    var chunks = [];
    var out = {
        write: function (chunk) { chunks.push(chunk); },
        end: function () {}
    };
    var vmc = createVmc(locals, out, options);
    compiledScript(vmc, function (err) {
        if (err)
            callback(err);
        else
            callback(undefined, chunks.join(""));
    });
}

function renderToStream(locals, stream, options, callback) {
    if (typeof options === "function") {
        callback = options;
        options = undefined;
    }
    locals = locals || {};
    if (typeof callback !== "function") {
        return new Promise(function (resolve, reject) {
            renderToStream(locals, stream, options, function (err) {
                if (err)
                    reject(err);
                else
                    resolve();
            });
        });
    }
    var vmc = createVmc(locals, stream, options);
    compiledScript(vmc, function (err) {
        try {
            stream.end();
        } catch (e) {}
        callback(err);
    });
}

render.render = render;
render.renderToStream = renderToStream;
render.createTemplate = createTemplate;
render.compiledScript = compiledScript;
render.variables = variables;

module.exports = render;
`;
    }

    /**
     * Alias for generateModule().
     */
    public genModule(): string {
        return this.generateModule();
    }

    /**
     * Check whether this template has been compiled or not.
     *
     * @returns True if compiled, False otherwise.
     */
    public isCompiled() {
        return !!this._compiledScript;
    }

    public compile() {
        const self = this;
        try {
            // Stop the active compiler, if any
            this._compiler?.cancel();
        } catch (e) {}

        try {
            const jsfile = self._filename.replace(/\.nhp$/, "") + ".compiled.nhp.js";
            if (readSourceFiles)
              fs.readFile(jsfile, "utf8", function(err, source) {
                try {
                  if (err)
                    throw err;
                  const data = JSON.parse(source);
                  (self as any).variables = data.variables;
                  self._compiledScript = eval(data.source);
                  self.emit("compiled");
                  self.emit("updated");
                } catch (e) {
                  logger.warning("Failed to optimize", self._filename, e);
                  if (!self._compiledScript)
                    self._compiledScript = e;
                  self.emit("error", e);
                }
              });
            else {
              logger.gears("Compiling", this._filename);
                const compiler = this._compiler = new Compiler(this._nhp, this._dirname, this._filename);
                compiler.compile(fs.createReadStream(this._filename), function (err: Error) {
                  try {
                      if (err) throw err;
                  } catch (e) {
                      logger.warning("Failed to compile", self._filename, e);
                      if (!self._compiledScript)
                          self._compiledScript = e;
                      self.emit("error", e);
                      return;
                  }
                  compiler.inlineIncludes(function (err?: Error) {
                  try {
                      if (err) throw err;
                      var firstTime = !self._compiledScript;

                      compiler.optimize(self._nhp.constants, function (err: Error) {
                          try {
                              if (err) {
                                  logger.warning(err);
                                  throw new Error("Failed to optimize: " + self._filename + ": " + err);
                              }

                                self._source = "" + compiler.generateSource();
                              var ignoredStack = [];
                              var inCatchOrFunction = false;
                              var ignored = IGNORED_KEYWORDS.slice(0);
                              var match: any, inquote: any = false, variables: Array<String> = [];
                              var reg = /(\\?'|\\?"|}|(^|[\^~\/\%\=\<\>\|\&\!+\-\[{\s;\(]|\n)([$A-Z_][0-9A-Z_$]*)(\b|$)|{)/gi;
                              while (match = reg.exec(self._source)) {
                                  if (inCatchOrFunction) {
                                    const mat = match[3];
                                    if (/^{/.test(match[0])) {
                                      inCatchOrFunction = false;
                                      if (mat)
                                        if (variables.indexOf(mat) == -1 &&
                                          ignored.indexOf(mat) == -1)
                                            variables.push(mat);
                                    } else if (mat)
                                      ignored.push(mat);
                                  } else if(/^{/.test(match[0])) {
                                    ignoredStack.push(ignored.slice(0));
                                    const mat = match[3];
                                    if (mat && variables.indexOf(mat) == -1 &&
                                      ignored.indexOf(mat) == -1)
                                        variables.push(mat);
                                  } else if(match[0] == "}") {
                                    ignored = ignoredStack.pop() || [];
                                  } else if (inquote) {
                                      if (match[0] == "\\\"" || match[0] == "\\'")
                                          continue;
                                      if (inquote == match[0])
                                          inquote = false;
                                      else
                                          continue;
                                  } else if (match[0] == "\"" || match[0] == "'")
                                      inquote = match[0];
                                  else {
                                    const mat = match[3];
                                    if (mat) {
                                      if (mat == "catch" || mat == "function") {
                                        ignoredStack.push(ignored.slice(0));
                                        inCatchOrFunction = true;
                                      } else {
                                        if (variables.indexOf(mat) == -1 &&
                                          ignored.indexOf(mat) == -1)
                                            variables.push(mat);
                                      }
                                    }
                                  }
                              }

                              var first = 1;
                              const basename = path.basename(self._filename);
                              var modifiedSource = "(function tmpl_" + basename.replace(/\W+/g, "_") + "(vmc, __next) {const env=vmc.env;var ";
                              variables.forEach(function (variable) {
                                if (first)
                                  first = 0;
                                else
                                  modifiedSource += ", ";
                                modifiedSource += variable;
                              });
                              first = 1;
                              modifiedSource += ";const __updateVars = function() {";
                              variables.forEach(function (variable) {
                                if (first)
                                  first = 0;
                                else
                                  modifiedSource += ";";
                                modifiedSource += variable + "=" + JSON.stringify(variable) + " in vmc?vmc." + variable + " : env." + variable;
                              });
                              modifiedSource += "};__updateVars();";
                              modifiedSource += self._source + "})\n//# sourceURL=" + path.basename(self._filename) + ".js";
                              self._compiledScript = eval(self._compiledSource = modifiedSource);
                              (self as any).variables = variables;

                              if (firstTime)
                                  self.emit("compiled");
                              self.emit("updated");

                              logger.gears("Compiled", self._filename);
                              if (writeSourceFiles)
                                fs.writeFile(jsfile, JSON.stringify({variables,source:modifiedSource}), function(err) {
                                  if (err)
                                    logger.warning(err);
                                });
                              delete self._compiler
                          } catch (e) {
                              logger.error("Failed to compile", self._filename, self._compiledSource || self._source, e);
                              self.emit("error", e);
                          }
                      });
                  } catch (e) {
                      logger.warning("Failed to optimize", self._filename, e);
                      if (!self._compiledScript)
                          self._compiledScript = e;
                      self.emit("error", e);
                  }
                  });
              });
            }
        } catch (e) {
            logger.warning("Failed to compile", self._filename, e);
            if (!self._compiledScript)
                self._compiledScript = e;
            self.emit("error", e);
        }
    }


    protected run(context: any, out: NodeJS.WritableStream, callback: (err?: Error) => void) {
        if (!this._compiledScript)
            throw new Error("Not compiled yet");
        if (this._compiledScript instanceof Error)
            throw this._compiledScript;

        var vmc: {
            env: any,
            __next: Function,
            __out: htmlparser2.Parser,
            [key: string]: any
        };

//        if(context && context.cache) {
//            var cache: string;
//            if(context.cache === true)
//                context.cache = crypto.createHash('md5').update(JSON.stringify(options, function(key, val) {
//                    if(key == "cache")
//                        return;
//                    return val;
//                })).digest("hex");
//            if(cache = this._cache[context.cache]) {
//                out.write(cache);
//                return callback(undefined);
//            }
//
//            const cb = callback;
//            cache = context.cache;
//            out = new SplitBufferedWritable(out);
//            callback = (err?: Error) => {
//                if(err)
//                    cb(err);
//                else {
//                    this._cache[cache] = (out as SplitBufferedWritable).buffer;
//                    cb();
//                }
//            }
//            context.cache == true;
//        }

        vmc = {} as any;
        _.assign(vmc, this._nhp.constants);
        vmc.env = vmc.env || {};

        var self = this;
        var options = this._nhp.options;
        if (options.tidyOutput) {
            var realOut = out, parser: htmlparser2.Parser;
            var openElements: string[] = [];
            var inTag = function (regex: RegExp) {
                try {
                    openElements.forEach(function (tag: string) {
                        if (regex.test(tag))
                            throw Template.$break;
                    });
                } catch (e) {
                    if (e !== Template.$break)
                        throw e;
                    return true;
                }
                return false;
            };
            var tagCache: any = {};
            var updateTagCache = function () {
                tagCache.echo = (tagCache.raw = inTag(Template.rawElements)) || inTag(Template.echoElements);
            };
            var validComment: any;
            var textTidyBuffer = "";
            if (options.tidyComments) {
                if (options.tidyComments == "not-if")
                    validComment = /^\[if .+$/;
                else
                    validComment = false;
            } else
                validComment = /.+/;
            var endsInSpace = /^.*\s$/, startsWithSpace = /^\s.*$/, endSpace = true;
            var dumpBuffer = function () {
                if (textTidyBuffer) {
                    textTidyBuffer = textTidyBuffer.replace(/\s+/gm, " ");
                    var _endSpace = endsInSpace.test(textTidyBuffer);
                    if (endSpace && startsWithSpace.test(textTidyBuffer))
                        textTidyBuffer = textTidyBuffer.substring(1);
                    if (textTidyBuffer) {
                        realOut.write(textTidyBuffer);
                        textTidyBuffer = "";
                    }
                    endSpace = _endSpace;
                }
            }
            parser = vmc.__out = new htmlparser2.Parser({
                onopentag: function (name, attribs) {
                    dumpBuffer();
                    openElements.push(name);
                    updateTagCache();

                    realOut.write("<" + name);
                    for (var key in attribs) {
                        var value = attribs[key];
                        if ((options.tidyAttribs || []).indexOf(value) > -1)
                            continue;

                        realOut.write(" " + key + "=\"" + value + "\"");
                    }
                    if (Compiler.isVoidElement(name))
                        realOut.write(" />");
                    else
                        realOut.write(">");
                },
                ontext: function (text) {
                    if (tagCache.raw)
                        realOut.write(text);
                    else
                        textTidyBuffer += text;
                },
                onclosetag: function (name) {
                    if (!Compiler.isVoidElement(name)) {
                        dumpBuffer();
                        realOut.write("</" + name + ">");
                    }
                    openElements.pop();
                    updateTagCache();
                },
                onprocessinginstruction: function (name, data) {
                    dumpBuffer();
                    realOut.write("<" + data + ">\n"); // Assume doctype
                    // TODO: Check if this is the first thing being written
                },
                oncomment: function (data) {
                    if (validComment && validComment.test(data)) {
                        dumpBuffer();
                        realOut.write("<!--" + data + "-->");
                    }
                },
                onerror: function (err) {
                    logger.warning(err);
                    callback(err);
                    callback = function () {};
                },
                onend: function () {
                    dumpBuffer();
                    realOut.end();
                }
            }, { decodeEntities: false }) as any;
        } else
            vmc.__out = out as any;
        vmc._ = _;
        vmc.__ = function (text: String): String{
            return text;
        };
        vmc.__series = async.series;
        vmc.__dirname = this._dirname;
        vmc.__filename = this._filename;
        vmc.__each = function (eachOf: any, iterator: (entry: any, callback: Function) => void, callback: (err?: Error | null) => void) {
            var calls = 0;
            if (_.isArray(eachOf)) {
                if (eachOf.length > 50)
                    async.eachSeries(eachOf, function (entry: any, callback: Function) {
                        if (!(calls++ % 50))
                            process.nextTick(function () {
                                iterator(entry, callback);
                            });
                        else
                            iterator(entry, callback);
                    }, callback);
                else
                    async.eachSeries(eachOf, iterator, callback);
            } else if (_.isObject(eachOf)) {
                const object = eachOf as {[key: string]: any};
                async.eachSeries(_.keys(eachOf), function (key, callback) {
                    iterator({
                        "key": key,
                        "value": object[key]
                    }, callback);
                }, callback);
            } else
                callback(); // Silently fail
        };
        vmc.__add = function (to: string, what: any) {
            var arr = vmc.env[to];
            if (!_.isArray(arr))
                vmc.env[to] = arr = [];
            arr.push(what);
        };
        vmc.__set = function (what: string, to: any) {
            vmc.env[what] = to;
        };
        vmc.__map = function (what: string, at: string, to: any) {
            var map = vmc.env[what];
            if (!_.isObject(map))
                vmc.env[what] = map = {};
            map[at] = to;
        };
        vmc.__get = function (what: string) {
            return vmc.env[what];
        };
        vmc.__error = function (err: any, attr: any, triple: any) {
            err = "" + err;
            if (attr) {
                if (triple)
                    return encodeURIComponent(err).replace("%20", "+");
                return Template.encodeHTML(err, true);
            }
            return "<error>" + Template.encodeHTML(err) + "</error>";
        }
        vmc.__include = function (file: any, _cb: any, root?: string) {
            const cb = function(err?: Error) {
                if (err)
                    vmc.__out.write(vmc.__error(err));
                _cb();
            }
            var template = self._nhp.template(path.resolve(root || self._dirname, file));
            const compiledScript = template._compiledScript;
            if (compiledScript)
                compiledScript(vmc, cb);
            else {
                var onCompiled: Function, onError: Function;
                template.once("compiled", onCompiled = function () {
                    template.removeListener("compiled", onCompiled as any);
                    template.removeListener("error", onError as any);
                    if (template._compiledScript)
                        template._compiledScript(vmc, cb);
                    else {
                        vmc.__out.write(vmc.__error(new Error("Template compiled emitted, but implementation is missing")));
                        cb();
                    }
                });
                template.once("error", onError = function (err: Error) {
                    template.removeListener("compiled", onCompiled as any);
                    template.removeListener("error", onError as any);
                    out.write(vmc.__error(err));
                    logger.warning(err);
                    cb();
                });
            }
        }
        vmc.__encode = Template.encodeHTML;
        vmc.__resolver = function (name: string, callback: Function) {
            self._nhp.resolver(name)(callback);
        }
        vmc.__string = function (data: string, attr: boolean, triple: boolean) {
            data = "" + data;
            if (attr) {
                if (triple)
                    return encodeURIComponent(data).replace("%20", "+");
                return Template.encodeHTML(data, true);
            } else if (triple)
                return data;
            return Template.encodeHTML(data);
        }
        _.assign(vmc, context);

        this._compiledScript(vmc, function(err?: Error) {
            if (options.tidyOutput)
                vmc.__out.end();
            else
                out.end();
            callback(err);
        });
    }

    destroy() {
        if (this._fswatcher)
            this._fswatcher.close();
    }
}

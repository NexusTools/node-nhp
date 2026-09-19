"use strict";
/// <reference types="node" />
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Template = void 0;
const log = require("nulllogger");
const htmlparser2 = require("htmlparser2");
const chokidar = require("chokidar");
const events = require("events");
const stream_1 = require("stream");
const path = require("path");
const _ = require("lodash");
const fs = require("fs");
const logger = new log("nhp");
var IGNORED_KEYWORDS = ['__updateVars', 'JSON', 'Array', 'Date', "abstract", "async", "await", "arguments", "boolean", "break", "byte", "case", "catch", "char", "class", "const", "continue", "debugger", "default", "delete", "do", "double", "else", "enum", "eval", "export", "extends", "false", "final", "finally", "float", "for", "function", "goto", "if", "implements", "import", "in", "instanceof", "int", "interface", "let", "long", "native", "new", "null", "package", "private", "protected", "public", "return", "short", "static", "super", "switch", "synchronized", "this", "throw", "throws", "transient", "true", "try", "typeof", "var", "void", "volatile", "while", "with", "yield", "e", "__next", "vmc", "env"];
var VMC_MEMBERS = new Set(["__", "_", "__out", "__$out", "__$each", "__$add", "__$set", "__$map", "__$get", "__$error", "__$include", "__$resolver", "__$string", "__$encode"]);
var ENV_VALUES = new Set(["__filename", "__dirname"]);
const NHP_1 = require("./NHP");
const Compiler_1 = require("./Compiler");
const readSourceFiles = process.env.NHP_READ_SOURCE;
const writeSourceFiles = process.env.NHP_WRITE_SOURCE;
class BufferedWritable extends stream_1.Writable {
    constructor() {
        super(...arguments);
        this.buffer = "";
    }
    _write(chunk, encoding, callback) {
        this.buffer += chunk.toString("utf8");
        callback();
    }
}
// Virtual Machine Context (VMC) class for template rendering
class VMC {
    constructor(out, filename, nhp) {
        this.__$env = {};
        this.__$out = out;
        this.__$filename = filename;
        this.__$dirname = path.dirname(filename);
        this.__$nhp = nhp;
        this._ = _;
        Object.assign(this.__$env, {
            __filename: this.__$filename,
            __dirname: this.__$dirname
        });
    }
    get __out() {
        return this.__$out;
    }
    __(text) {
        const translate = this.__$env.__;
        if (typeof translate === "function")
            return translate(text);
        return text;
    }
    __$proxy(what) {
        const vmc = this;
        return new Proxy(function () { }, {
            apply(_, thisArg, args) {
                const value = vmc.__$env[what];
                if (typeof value !== "function")
                    throw new TypeError(what + " is not a function");
                return value.apply(vmc, args);
            },
            get(_, prop) {
                const v = vmc.__$env[what];
                if (prop === "then")
                    return (resolve, reject) => Promise.resolve(v).then(resolve, reject);
                if (v == undefined)
                    return undefined;
                if (prop === Symbol.toPrimitive)
                    return () => v;
                const val = v[prop];
                if (val instanceof Function)
                    return function (...args) {
                        return val.apply(v, args);
                    };
                return val;
            }
        });
    }
    __$each(eachOf, iterator) {
        return __awaiter(this, void 0, void 0, function* () {
            if (_.isArray(eachOf))
                for (const item of eachOf)
                    yield iterator(item);
            else if (_.isObject(eachOf))
                for (const key in eachOf)
                    yield iterator({ "key": key, "value": eachOf[key] });
            else
                return Promise.reject(new Error("Invalid eachOf argument"));
        });
    }
    __$add(to, what) {
        var arr = this.__$env[to];
        if (!_.isArray(arr))
            this.__$env[to] = arr = [];
        arr.push(what);
    }
    __$set(what, to) {
        this.__$env[what] = to;
    }
    __$map(what, at, to) {
        var map = this.__$env[what];
        if (!_.isObject(map))
            this.__$env[what] = map = {};
        map[at] = to;
    }
    __$get(what) {
        return this.__$env[what];
    }
    __$error(err, attr = false, triple = false) {
        err = "" + err;
        if (attr) {
            if (triple)
                return encodeURIComponent(err).replace("%20", "+");
            return Template.encodeHTML(err, true);
        }
        return "<error>" + Template.encodeHTML(err) + "</error>";
    }
    __$include(file, root) {
        return __awaiter(this, void 0, void 0, function* () {
            var template = this.__$nhp.template(path.resolve(root || this.__$dirname, file));
            if (!template._compiledScript) {
                yield new Promise((resolve, reject) => {
                    var onCompiled, onError;
                    template.once("compiled", onCompiled = () => {
                        template.removeListener("error", onError);
                        resolve();
                    });
                    template.once("error", onError = (err) => {
                        template.removeListener("compiled", onCompiled);
                        reject(err);
                    });
                });
            }
            if (!template._compiledScript)
                throw new Error("Template compiled emitted, but implementation is missing");
            yield template._compiledScript(this);
        });
    }
    __$resolver(name) {
        return __awaiter(this, void 0, void 0, function* () {
            const resolver = this.__$nhp.resolver(name);
            return new Promise((resolve, reject) => {
                var settled = false;
                const callback = (err, value) => {
                    if (settled)
                        return;
                    settled = true;
                    if (err)
                        reject(err);
                    else
                        resolve(value);
                };
                try {
                    const result = resolver(callback);
                    if (result && typeof result.then === "function")
                        result.then((value) => callback(undefined, value), callback);
                    else if (result !== undefined)
                        callback(undefined, result);
                }
                catch (e) {
                    callback(e);
                }
            });
        });
    }
    __$string(data, attr = false, triple = false) {
        data = "" + data;
        if (attr) {
            if (triple)
                return encodeURIComponent(data).replace("%20", "+");
            return Template.encodeHTML(data, true);
        }
        else if (triple)
            return data;
        return Template.encodeHTML(data);
    }
}
class Template extends events.EventEmitter {
    static fromCompiled(filename, compiledScript, variables = [], nhp) {
        return new Template(filename, nhp || new NHP_1.NHP(undefined, undefined), false, compiledScript, variables);
    }
    constructor(filename, nhp, mutable = true, compiledScript, variables) {
        super();
        this._calledFunctions = [];
        this._cache = {};
        this._nhp = nhp;
        this._filename = filename;
        this._dirname = path.dirname(filename);
        this.addListener("error", function (err) {
            logger.warn(err);
        });
        if (compiledScript) {
            this._compiledScript = compiledScript;
            this.variables = variables || [];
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
    render(locals, cb) {
        if (typeof cb !== "function") {
            return new Promise((resolve, reject) => {
                this.render(locals, (err, html) => {
                    if (err)
                        reject(err);
                    else
                        resolve(html);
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
        this.renderToStream(locals, bufferedWritable, function (err) {
            if (err)
                cb(err);
            else
                cb(undefined, bufferedWritable.buffer);
        });
    }
    renderToStream(locals, stream, cb) {
        if (typeof cb !== "function") {
            return new Promise((resolve, reject) => {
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
            var onCompiled, onError;
            this.on("compiled", onCompiled = () => {
                this.removeListener("compiled", onCompiled);
                this.removeListener("error", onError);
                this.run(locals, stream, cb);
            });
            this.on("error", onError = (err) => {
                this.removeListener("compiled", onCompiled);
                this.removeListener("error", onError);
                cb(err);
            });
        }
    }
    static encodeHTML(html, attr = false) {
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
    getSource() {
        return this._source;
    }
    /**
     * Get the last successfully compiled JavaScript executable function source for this template.
     *
     * @returns The compiled function source, or undefined if not compiled yet.
     */
    getCompiledSource() {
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
    generateModule() {
        const compiledSource = this._compiledSource || this._source;
        if (!compiledSource) {
            throw new Error("Template is not compiled yet");
        }
        const variablesJson = JSON.stringify(this.variables || []);
        const calledFunctions = new Set(this._calledFunctions);
        if (calledFunctions.has("__$resolver"))
            calledFunctions.add("__$string");
        const usesProxy = compiledSource.indexOf("__$proxy(") > -1;
        const usesInclude = calledFunctions.has("__$include");
        const proxySource = usesProxy ? `
function createProxy(vmc, what) {
    return new Proxy(function () {}, {
        apply: function (_, thisArg, args) {
            var value = vmc.__$env[what];
            if (typeof value !== "function")
                throw new TypeError(what + " is not a function");
            return value.apply(vmc, args);
        },
        get: function (_, prop) {
            var value = vmc.__$env[what];
            if (prop === "then")
                return function (resolve, reject) { return Promise.resolve(value).then(resolve, reject); };
            if (value == null)
                return undefined;
            if (prop === Symbol.toPrimitive)
                return function () { return value; };
            var property = value[prop];
            if (typeof property === "function")
                return property.bind(value);
            return property;
        }
    });
}
` : "";
        const eachSource = calledFunctions.has("__$each") ? `
async function each(eachOf, iterator) {
    if (Array.isArray(eachOf))
        for (const entry of eachOf)
            await iterator(entry);
    else if (eachOf && typeof eachOf === "object")
        for (const key of Object.keys(eachOf))
            await iterator({ key: key, value: eachOf[key] });
    else
        throw new Error("Invalid eachOf argument");
}
` : "";
        const includeSource = usesInclude ? `
async function includeTemplate(vmc, file, root) {
    if (!vmc.__$nhp) {
        const NHP = require("nhp");
        vmc.__$nhp = new NHP();
    }
    var template = vmc.__$nhp.template(path.resolve(root || vmc.__$dirname, file));
    if (!template._compiledScript) {
        await new Promise(function (resolve, reject) {
            var onCompiled, onError;
            template.once("compiled", onCompiled = function () {
                template.removeListener("error", onError);
                resolve();
            });
            template.once("error", onError = function (err) {
                template.removeListener("compiled", onCompiled);
                reject(err);
            });
        });
    }
    if (!template._compiledScript)
        throw new Error("Template compiled emitted, but implementation is missing");
    await template._compiledScript(vmc);
}
` : "";
        const resolverSource = calledFunctions.has("__$resolver") ? `
async function resolveNamed(vmc, name) {
    if (!vmc.__$nhp) {
        const NHP = require("nhp");
        vmc.__$nhp = new NHP();
    }
    var resolver = vmc.__$nhp.resolver(name);
    return new Promise(function (resolve, reject) {
        var settled = false;
        function callback(err, value) {
            if (settled)
                return;
            settled = true;
            if (err)
                reject(err);
            else
                resolve(value);
        }
        try {
            var result = resolver(callback);
            if (result && typeof result.then === "function")
                result.then(function (value) { callback(undefined, value); }, callback);
            else if (result !== undefined)
                callback(undefined, result);
        } catch (err) {
            callback(err);
        }
    });
}
` : "";
        const vmcHelpers = [
            `get __out() { return this.__$out; }`,
            `get _() { return this.__$env._; }`,
            `__$error: function (err, attr, triple) { err = "" + err; if (attr) { if (triple) return encodeURIComponent(err).replace("%20", "+"); return encodeHTML(err, true); } return "<error>" + encodeHTML(err) + "</error>"; }`,
            calledFunctions.has("__") ? `__: function (text) { var translate = this.__$env.__; return typeof translate === "function" ? translate(text) : text; }` : "",
            usesProxy ? `__$proxy: function (what) { return createProxy(this, what); }` : "",
            calledFunctions.has("__$each") ? `__$each: each` : "",
            calledFunctions.has("__$add") ? `__$add: function (to, what) { var env = this.__$env, arr = env[to]; if (!Array.isArray(arr)) env[to] = arr = []; arr.push(what); }` : "",
            calledFunctions.has("__$set") ? `__$set: function (what, to) { this.__$env[what] = to; }` : "",
            calledFunctions.has("__$map") ? `__$map: function (what, at, to) { var env = this.__$env, map = env[what]; if (!map || typeof map !== "object") env[what] = map = {}; map[at] = to; }` : "",
            calledFunctions.has("__$get") ? `__$get: function (what) { return this.__$env[what]; }` : "",
            calledFunctions.has("__$encode") ? `__$encode: encodeHTML` : "",
            calledFunctions.has("__$string") ? `__$string: function (data, attr, triple) { data = "" + data; if (attr) { if (triple) return encodeURIComponent(data).replace("%20", "+"); return encodeHTML(data, true); } if (triple) return data; return encodeHTML(data); }` : "",
            usesInclude ? `__$include: function (file, root) { return includeTemplate(this, file, root); }` : "",
            calledFunctions.has("__$resolver") ? `__$resolver: function (name) { return resolveNamed(this, name); }` : ""
        ].filter(Boolean).join(",\n    ");
        return `"use strict";
${usesInclude ? `const path = require("path");` : ""}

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

${proxySource}${eachSource}${includeSource}${resolverSource}

const sharedVmcImpl = {
    ${vmcHelpers}
};

function createVmc(locals, out, options) {
    var nhp = options && options.nhp;
    var env = Object.assign({}, nhp ? nhp.constants : {}, locals || {}, {
        __filename: __filename,
        __dirname: __dirname
    });
    var vmc = Object.create(sharedVmcImpl);
    vmc.__$env = env;
    vmc.__$out = out;
    vmc.__$filename = __filename;
    vmc.__$dirname = __dirname;
    vmc.__$nhp = nhp;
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
    Promise.resolve(compiledScript(vmc)).then(function () {
        callback(undefined, chunks.join(""));
    }, callback);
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
    Promise.resolve(compiledScript(vmc)).then(function () {
        try {
            stream.end();
        } catch (e) {}
        callback();
    }, callback);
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
    genModule() {
        return this.generateModule();
    }
    /**
     * Check whether this template has been compiled or not.
     *
     * @returns True if compiled, False otherwise.
     */
    isCompiled() {
        return !!this._compiledScript;
    }
    compile() {
        var _a;
        const self = this;
        try {
            // Stop the active compiler, if any
            (_a = this._compiler) === null || _a === void 0 ? void 0 : _a.cancel();
        }
        catch (e) { }
        try {
            const jsfile = self._filename.replace(/\.nhp$/, "") + ".compiled.nhp.js";
            if (readSourceFiles)
                fs.readFile(jsfile, "utf8", function (err, source) {
                    try {
                        if (err)
                            throw err;
                        const data = JSON.parse(source);
                        self.variables = data.variables;
                        self._calledFunctions = data.calledFunctions || [];
                        self._compiledScript = eval(data.source);
                        self.emit("compiled");
                        self.emit("updated");
                    }
                    catch (e) {
                        logger.warning("Failed to optimize", self._filename, e);
                        if (!self._compiledScript)
                            self._compiledScript = e;
                        self.emit("error", e);
                    }
                });
            else {
                logger.gears("Compiling", this._filename);
                const compiler = this._compiler = new Compiler_1.Compiler(this._nhp, this._dirname, this._filename);
                compiler.compile(fs.createReadStream(this._filename), function (err) {
                    try {
                        if (err)
                            throw err;
                    }
                    catch (e) {
                        logger.warning("Failed to compile", self._filename, e);
                        if (!self._compiledScript)
                            self._compiledScript = e;
                        self.emit("error", e);
                        return;
                    }
                    compiler.inlineIncludes(function (err) {
                        try {
                            if (err)
                                throw err;
                            var firstTime = !self._compiledScript;
                            compiler.optimize(self._nhp.constants, function (err) {
                                try {
                                    if (err) {
                                        logger.warning(err);
                                        throw new Error("Failed to optimize: " + self._filename + ": " + err);
                                    }
                                    self._calledFunctions = compiler.getCalledFunctions();
                                    self._source = "" + compiler.generateSource();
                                    var ignoredStack = [];
                                    var inCatchOrFunction = false;
                                    var ignored = IGNORED_KEYWORDS.slice(0);
                                    var match, inquote = false, variables = [];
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
                                            }
                                            else if (mat)
                                                ignored.push(mat);
                                        }
                                        else if (/^{/.test(match[0])) {
                                            ignoredStack.push(ignored.slice(0));
                                            const mat = match[3];
                                            if (mat && variables.indexOf(mat) == -1 &&
                                                ignored.indexOf(mat) == -1)
                                                variables.push(mat);
                                        }
                                        else if (match[0] == "}") {
                                            ignored = ignoredStack.pop() || [];
                                        }
                                        else if (inquote) {
                                            if (match[0] == "\\\"" || match[0] == "\\'")
                                                continue;
                                            if (inquote == match[0])
                                                inquote = false;
                                            else
                                                continue;
                                        }
                                        else if (match[0] == "\"" || match[0] == "'")
                                            inquote = match[0];
                                        else {
                                            const mat = match[3];
                                            if (mat) {
                                                if (mat == "catch" || mat == "function") {
                                                    ignoredStack.push(ignored.slice(0));
                                                    inCatchOrFunction = true;
                                                }
                                                else {
                                                    if (variables.indexOf(mat) == -1 &&
                                                        ignored.indexOf(mat) == -1)
                                                        variables.push(mat);
                                                }
                                            }
                                        }
                                    }
                                    var first = 1;
                                    const basename = path.basename(self._filename);
                                    var modifiedSource = "(async function tmpl_" + basename.replace(/\W+/g, "_") + "(vmc) {const env=vmc.__$env;";
                                    variables.forEach(function (variable) {
                                        if (first) {
                                            modifiedSource += "const ";
                                            first = 0;
                                        }
                                        else
                                            modifiedSource += ", ";
                                        if (VMC_MEMBERS.has(variable))
                                            modifiedSource += variable + "=typeof vmc[" + JSON.stringify(variable) + "]===\"function\"?vmc[" + JSON.stringify(variable) + "].bind(vmc):vmc[" + JSON.stringify(variable) + "]";
                                        else if (ENV_VALUES.has(variable))
                                            modifiedSource += variable + "=env[" + JSON.stringify(variable) + "]";
                                        else
                                            modifiedSource += variable + "=vmc.__$proxy(" + JSON.stringify(variable) + ")";
                                    });
                                    if (!first)
                                        modifiedSource += ";";
                                    modifiedSource += self._source + "})\n//# sourceURL=" + path.basename(self._filename) + ".js";
                                    self._compiledScript = eval(self._compiledSource = modifiedSource);
                                    self.variables = variables.filter((variable) => !VMC_MEMBERS.has(variable));
                                    if (firstTime)
                                        self.emit("compiled");
                                    self.emit("updated");
                                    logger.gears("Compiled", self._filename);
                                    if (writeSourceFiles)
                                        fs.writeFile(jsfile, JSON.stringify({ variables, calledFunctions: self._calledFunctions, source: modifiedSource }), function (err) {
                                            if (err)
                                                logger.warning(err);
                                        });
                                    delete self._compiler;
                                }
                                catch (e) {
                                    logger.error("Failed to compile", self._filename, self._compiledSource || self._source, e);
                                    self.emit("error", e);
                                }
                            });
                        }
                        catch (e) {
                            logger.warning("Failed to optimize", self._filename, e);
                            if (!self._compiledScript)
                                self._compiledScript = e;
                            self.emit("error", e);
                        }
                    });
                });
            }
        }
        catch (e) {
            logger.warning("Failed to compile", self._filename, e);
            if (!self._compiledScript)
                self._compiledScript = e;
            self.emit("error", e);
        }
    }
    run(context, out, callback) {
        if (!this._compiledScript)
            throw new Error("Not compiled yet");
        if (this._compiledScript instanceof Error)
            throw this._compiledScript;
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
        var options = this._nhp.options;
        var __out;
        if (options.tidyOutput) {
            var realOut = out, parser;
            var openElements = [];
            var inTag = function (regex) {
                try {
                    openElements.forEach(function (tag) {
                        if (regex.test(tag))
                            throw Template.$break;
                    });
                }
                catch (e) {
                    if (e !== Template.$break)
                        throw e;
                    return true;
                }
                return false;
            };
            var tagCache = {};
            var updateTagCache = function () {
                tagCache.echo = (tagCache.raw = inTag(Template.rawElements)) || inTag(Template.echoElements);
            };
            var validComment;
            var textTidyBuffer = "";
            if (options.tidyComments) {
                if (options.tidyComments == "not-if")
                    validComment = /^\[if .+$/;
                else
                    validComment = false;
            }
            else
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
            };
            parser = __out = new htmlparser2.Parser({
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
                    if (Compiler_1.Compiler.isVoidElement(name))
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
                    if (!Compiler_1.Compiler.isVoidElement(name)) {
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
                    callback = function () { };
                },
                onend: function () {
                    dumpBuffer();
                    realOut.end();
                }
            }, { decodeEntities: false });
        }
        else
            __out = out;
        const vmc = new VMC(__out, this._filename, this._nhp);
        _.assign(vmc.__$env, this._nhp.constants);
        _.assign(vmc.__$env, context);
        Promise.resolve(this._compiledScript(vmc)).then(function () {
            if (options.tidyOutput)
                vmc.__$out.end();
            else
                out.end();
            callback();
        }, callback);
    }
    destroy() {
        if (this._fswatcher)
            this._fswatcher.close();
    }
}
exports.Template = Template;
Template.echoElements = /(title|body|error)/;
Template.rawElements = /(textarea|script|style|pre)/;
Template.$break = new Object();
//# sourceMappingURL=Template.js.map
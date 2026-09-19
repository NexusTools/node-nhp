"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Compiler = void 0;
const htmlparser2 = require("htmlparser2");
const log = require("nulllogger");
const stream = require("stream");
const fs = require("fs");
const path = require("path");
const _ = require("lodash");
const Moustache_1 = require("./Instructions/Moustache");
const Translate_1 = require("./Instructions/Translate");
const Echo_1 = require("./Instructions/Echo");
const Include_1 = require("./Instructions/Include");
const Partial_1 = require("./Instructions/Partial");
const logger = new log("nhp");
class Compiler {
    static isVoidElement(el) {
        return Compiler.voidElements.indexOf(el) > -1;
    }
    constructor(nhp, basePath, filename) {
        this._instructions = [];
        this._nhp = nhp;
        this._basePath = basePath;
        this._filename = filename;
    }
    static compileText(text, compiler, attrib = false) {
        var at = 0, next;
        while ((next = text.indexOf("{{", at)) > -1) {
            var size;
            var raw;
            var end = -1;
            if (text.substring(next + 2, next + 3) == "{") {
                end = text.indexOf("}}}", next + (size = 3));
                raw = true;
            }
            else {
                end = text.indexOf("}}", next + (size = 2));
                raw = false;
            }
            if (end < 0)
                break; // No end, just output the malformed code...
            if (next > at) {
                var data = text.substring(next, at);
                compiler._instructions.push(new Echo_1.Echo(data.replace('"', "&quote;")));
            }
            var moustache = text.substring(next + size, end);
            compiler._instructions.push(new Moustache_1.Moustache(moustache, attrib, raw));
            at = end + size;
        }
        if (at < text.length) {
            const snippet = text.substring(at);
            compiler._instructions.push(attrib || !/[a-z]/i.test(snippet) ? new Echo_1.Echo(snippet) : new Translate_1.Translate(snippet));
        }
    }
    compile(source, callback) {
        var _a;
        try {
            (_a = this.cancelActive) === null || _a === void 0 ? void 0 : _a.call(this);
        }
        catch (e) { }
        var self = this;
        var parser;
        var cancelled = false;
        var onData;
        var onEnd;
        var onError;
        this.cancelActive = function () {
            cancelled = true;
            try {
                source.removeListener("data", onData);
                source.removeListener("end", onEnd);
                source.removeListener("error", onError);
            }
            catch (e) { }
            callback = function () { };
            self.cancelActive = undefined;
        };
        var self = this;
        if (_.isString(source)) {
            var nsource = new stream.Readable;
            nsource.push(source);
            nsource.push(null);
            source = nsource;
        }
        else if (!(source instanceof stream.Readable))
            throw "Source must be a readable stream or a string";
        parser = new htmlparser2.Parser({
            onopentag: function (name, attribs) {
                self._instructions.push(new Echo_1.Echo("<" + name));
                for (var key in attribs) {
                    self._instructions.push(new Echo_1.Echo(" " + key + "=\""));
                    Compiler.compileText(attribs[key], self, true);
                    self._instructions.push(new Echo_1.Echo("\""));
                }
                if (Compiler.isVoidElement(name))
                    self._instructions.push(new Echo_1.Echo(" />"));
                else
                    self._instructions.push(new Echo_1.Echo(">"));
            },
            ontext: function (text) {
                Compiler.compileText(text, self);
            },
            onclosetag: function (name) {
                if (!Compiler.isVoidElement(name))
                    self._instructions.push(new Echo_1.Echo("</" + name + ">"));
            },
            onprocessinginstruction: function (name, data) {
                try {
                    if (name.charAt(0) === "?") {
                        const instructionName = name.substring(1);
                        const instructionData = data.substring(name.length).replace(/\?$/, "").trim();
                        self._instructions.push(self._nhp.processingInstruction(instructionName, instructionData));
                    }
                    else
                        self._instructions.push(new Echo_1.Echo("<" + data + ">"));
                }
                catch (e) {
                    logger.warning(e);
                    self._instructions.push(new Echo_1.Echo("<error>" + ("" + e).replace("<", "&lt;").replace(">", "&gt;") + "</error>"));
                }
            },
            oncomment: function (data) {
                self._instructions.push(new Echo_1.Echo("<!--" + data + "-->"));
            },
            oncommentend: function () {
            },
            onerror: function (err) {
                callback(err);
            },
            onend: function () {
                callback();
            }
        }, { xmlMode: true });
        onData = function (chunk) {
            parser.write(chunk.toString());
        };
        onEnd = function () {
            parser.end();
        };
        onError = function (err) {
            callback(err);
        };
        if (!cancelled) {
            source.on("data", onData);
            source.on("end", onEnd);
            source.on("error", onError);
        }
    }
    /**
     * Recursively resolve any `<?include?>` directives whose file (and root, if
     * given) are static string literals, by compiling the referenced file into a
     * partial function which is called in place. Each distinct file is only
     * compiled once, so repeated includes reuse the same generated function.
     * Includes with dynamic expressions are left as-is and resolved at runtime.
     */
    inlineIncludes(callback, seen, partials) {
        const self = this;
        const visited = seen || new Set(self._filename ? [path.resolve(self._filename)] : []);
        const registry = self._partials = partials || new Map();
        const processAt = function (index) {
            if (index >= self._instructions.length) {
                callback();
                return;
            }
            const instruction = self._instructions[index];
            if (instruction instanceof Include_1.Include) {
                const staticFile = instruction.resolveStaticFile(self._basePath);
                if (staticFile !== undefined) {
                    if (visited.has(staticFile)) {
                        callback(new Error("Circular include detected: " + staticFile));
                        return;
                    }
                    const existing = registry.get(staticFile);
                    if (existing) {
                        self._instructions[index] = new Partial_1.Partial(existing.name);
                        processAt(index + 1);
                        return;
                    }
                    fs.readFile(staticFile, "utf8", function (err, content) {
                        if (err) {
                            callback(err);
                            return;
                        }
                        const subCompiler = new Compiler(self._nhp, path.dirname(staticFile), staticFile);
                        const entry = {
                            name: "__$partial" + registry.size,
                            compiler: subCompiler
                        };
                        registry.set(staticFile, entry);
                        const nextVisited = new Set(visited);
                        nextVisited.add(staticFile);
                        subCompiler.compile(content, function (err) {
                            if (err) {
                                callback(err);
                                return;
                            }
                            subCompiler.inlineIncludes(function (err) {
                                if (err) {
                                    callback(err);
                                    return;
                                }
                                self._instructions[index] = new Partial_1.Partial(entry.name);
                                processAt(index + 1);
                            }, nextVisited, registry);
                        });
                    });
                    return;
                }
            }
            processAt(index + 1);
        };
        processAt(0);
    }
    /**
     * Names of the partial functions generated for statically resolved includes.
     */
    getPartialNames() {
        if (!this._partials)
            return [];
        return Array.from(this._partials.values(), (entry) => entry.name);
    }
    generateSource() {
        var source = "";
        if (this._partials && this._partials.size) {
            source += "const __$partials={};";
            this._partials.forEach(function (entry) {
                source += "__$partials[" + JSON.stringify(entry.name) + "]=async function(){" + entry.compiler.generateBody() + "};";
            });
        }
        return source + this.generateBody();
    }
    generateBody() {
        var stack = [{
                first: true,
                popped: false,
                pushed: false,
                data: {}
            }];
        const stackControl = {
            push: function (data = {}) {
                var frame = stack[stack.length - 1];
                stack.push({
                    first: frame.first,
                    popped: frame.popped,
                    pushed: true,
                    data
                });
            },
            pop: function (newData) {
                if (stack.length < 2)
                    throw new Error("Cannot pop anymore frames from the stack...");
                const frame = stack.pop();
                if (!frame)
                    throw new Error("Cannot pop anymore frames from the stack...");
                const data = frame.data;
                const next = stack[stack.length - 1];
                if (next)
                    _.assign(next.data, newData);
                next.popped = true;
                return data;
            }
        };
        var source = "";
        this._instructions.forEach(function (instruction) {
            source += instruction.generateSource(stackControl, true);
        });
        if (stack.length !== 1)
            throw new Error("Unclosed instruction block");
        return source;
    }
    getCalledFunctions() {
        const functions = new Set();
        const collect = function (compiler) {
            compiler._instructions.forEach(function (instruction) {
                if (instruction.callsFunction)
                    functions.add(instruction.callsFunction);
            });
        };
        collect(this);
        if (this._partials)
            this._partials.forEach((entry) => collect(entry.compiler));
        return Array.from(functions);
    }
    optimize(constants, callback) {
        this.optimizeInstructions();
        if (this._partials)
            this._partials.forEach((entry) => entry.compiler.optimizeInstructions());
        callback();
    }
    optimizeInstructions() {
        var cBuffer = "";
        var optimized = [];
        this._instructions.forEach(function (instruction) {
            if (instruction instanceof Echo_1.Echo)
                cBuffer += instruction._data;
            else {
                if (cBuffer.length > 0) {
                    optimized.push(new Echo_1.Echo(cBuffer));
                    cBuffer = "";
                }
                optimized.push(instruction);
            }
        });
        if (cBuffer.length > 0)
            optimized.push(new Echo_1.Echo(cBuffer));
        this._instructions = optimized;
    }
    cancel() {
        var _a;
        try {
            (_a = this.cancelActive) === null || _a === void 0 ? void 0 : _a.call(this);
        }
        catch (e) { }
    }
}
exports.Compiler = Compiler;
Compiler.logicRegex = /^\?.+\?$/;
// https://github.com/fb55/htmlparser2/blob/748d3da71dc664afb8357aabfe6c4a6f74644a0e/lib/Parser.js#L59
Compiler.voidElements = [
    "area",
    "base",
    "basefont",
    "br",
    "col",
    "command",
    "embed",
    "frame",
    "hr",
    "img",
    "input",
    "isindex",
    "keygen",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr",
    //common self closing svg elements
    "path",
    "circle",
    "ellipse",
    "line",
    "rect",
    "use",
    "stop",
    "polyline",
    "polygone"
];
//# sourceMappingURL=Compiler.js.map
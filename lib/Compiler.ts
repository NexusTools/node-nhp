/// <reference types="node" />

import htmlparser2 = require("htmlparser2");
import log = require("nulllogger");
import stream = require("stream");
import fs = require("fs");
import path = require("path");
import _ = require("lodash");

import {Instruction} from "./Instruction"
import {NHP} from "./NHP"

// Instructions
import {Bundle} from "./Instructions/Bundle"
import {Moustache} from "./Instructions/Moustache"
import {MoustacheResolver} from "./Instructions/MoustacheResolver"
import {Translate} from "./Instructions/Translate"
import {Echo} from "./Instructions/Echo"
import {Include} from "./Instructions/Include"

const logger = new log("nhp");

export class Compiler {
    private static resolverRegex = /^\#/;
    private static logicRegex = /^\?.+\?$/;
    _instructions: Array<Instruction> = [];
    private _nhp: NHP;
    private _basePath: string;
    private _filename?: string;

    // https://github.com/fb55/htmlparser2/blob/748d3da71dc664afb8357aabfe6c4a6f74644a0e/lib/Parser.js#L59
    private static voidElements = [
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

    public static isVoidElement(el: string) {
        return Compiler.voidElements.indexOf(el) > -1;
    }

    constructor(nhp: NHP, basePath: string, filename?: string) {
        this._nhp = nhp;
        this._basePath = basePath;
        this._filename = filename;
    }

    private static compileText(text: string, compiler: Compiler, attrib: boolean = false) {
        var at = 0, next: number;
        while ((next = text.indexOf("{{", at)) > -1) {
            var size: number;
            var raw: boolean;
            var end = -1;
            if (text.substring(next + 2, next + 3) == "{") {
                end = text.indexOf("}}}", next + (size = 3));
                raw = true;
            } else {
                end = text.indexOf("}}", next + (size = 2));
                raw = false;
            }
            if (end < 0)
                break; // No end, just output the malformed code...

            if (next > at) {
                var data = text.substring(next, at);
                compiler._instructions.push(new Echo(data.replace('"', "&quote;")));
            }

            var moustache = text.substring(next + size, end);
            if (Compiler.resolverRegex.test(moustache))
                compiler._instructions.push(new MoustacheResolver(moustache.substring(1), attrib, raw));
            else
                compiler._instructions.push(new Moustache(moustache, attrib, raw));
            at = end + size;
        }
        if (at < text.length) {
            const snippet = text.substring(at);
            compiler._instructions.push(attrib || !/[a-z]/i.test(snippet) ? new Echo(snippet) : new Translate(snippet));
        }
    }

    private cancelActive?: () => void;
    public compile(source: any, callback: Function) {
        try {
            this.cancelActive?.();
        } catch (e) {}
        var self = this;
        var parser: htmlparser2.Parser;
        var cancelled: boolean = false;
        var onData: (chunk: any) => void;
        var onEnd: () => void;
        var onError: (err: Error) => void;
        this.cancelActive = function () {
            cancelled = true;
            try {
                source.removeListener("data", onData);
                source.removeListener("end", onEnd);
                source.removeListener("error", onError);
            } catch (e) {}
            callback = function () {}
            self.cancelActive = undefined;
        }
        var self = this;
        if (_.isString(source)) {
            var nsource = new stream.Readable;
            nsource.push(source);
            nsource.push(null);
            source = nsource;
        } else if (!(source instanceof stream.Readable))
            throw "Source must be a readable stream or a string";

        parser = new htmlparser2.Parser({
            onopentag: function (name, attribs) {
                self._instructions.push(new Echo("<" + name));
                for (var key in attribs) {
                    self._instructions.push(new Echo(" " + key + "=\""));
                    Compiler.compileText(attribs[key], self, true);
                    self._instructions.push(new Echo("\""));
                }
                if (Compiler.isVoidElement(name))
                    self._instructions.push(new Echo(" />"));
                else
                    self._instructions.push(new Echo(">"));
            },
            ontext: function (text) {
                Compiler.compileText(text, self);
            },
            onclosetag: function (name) {
                if (!Compiler.isVoidElement(name))
                    self._instructions.push(new Echo("</" + name + ">"));
            },
            onprocessinginstruction: function (name, data) {
                try {
                    if (name.charAt(0) === "?") {
                        const instructionName = name.substring(1);
                        const instructionData = data.substring(name.length).replace(/\?$/, "").trim();
                        self._instructions.push(self._nhp.processingInstruction(instructionName, instructionData));
                    } else
                        self._instructions.push(new Echo("<" + data + ">"));
                } catch (e) {
                    logger.warning(e);
                    self._instructions.push(new Echo("<error>" + ("" + e).replace("<", "&lt;").replace(">", "&gt;") + "</error>"));
                }
            },
            oncomment: function (data) {
                self._instructions.push(new Echo("<!--" + data + "-->"));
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
        onData = function(chunk: any) {
            parser.write(chunk.toString());
        };
        onEnd = function() {
            parser.end();
        };
        onError = function(err: Error) {
            callback(err);
        };
        if (!cancelled) {
            source.on("data", onData);
            source.on("end", onEnd);
            source.on("error", onError);
        }
    }

    /**
     * Recursively inline any `<?include?>` directives whose file (and root, if
     * given) are static string literals, by compiling the referenced file and
     * splicing its instructions in place. Includes with dynamic expressions are
     * left as-is and resolved at runtime instead.
     */
    public inlineIncludes(callback: (err?: Error) => void, seen?: Set<string>) {
        const self = this;
        const visited = seen || new Set<string>(self._filename ? [path.resolve(self._filename)] : []);
        const processAt = function (index: number) {
            if (index >= self._instructions.length) {
                callback();
                return;
            }
            const instruction = self._instructions[index];
            if (instruction instanceof Include) {
                const staticFile = instruction.resolveStaticFile(self._basePath);
                if (staticFile !== undefined) {
                    if (visited.has(staticFile)) {
                        callback(new Error("Circular include detected: " + staticFile));
                        return;
                    }
                    fs.readFile(staticFile, "utf8", function (err, content) {
                        if (err) {
                            callback(err);
                            return;
                        }
                        const subCompiler = new Compiler(self._nhp, path.dirname(staticFile), staticFile);
                        const nextVisited = new Set(visited);
                        nextVisited.add(staticFile);
                        subCompiler.compile(content, function (err?: Error) {
                            if (err) {
                                callback(err);
                                return;
                            }
                            subCompiler.inlineIncludes(function (err?: Error) {
                                if (err) {
                                    callback(err);
                                    return;
                                }
                                const inlined = subCompiler._instructions;
                                self._instructions.splice(index, 1, ...inlined);
                                processAt(index + inlined.length);
                            }, nextVisited);
                        });
                    });
                    return;
                }
            }
            processAt(index + 1);
        };
        processAt(0);
    }

    public generateSource() {
        type StackFrame = {
            first: boolean,
            popped: boolean,
            pushed: boolean,
            data: {[key: string]: any}
        };
        var stack: StackFrame[] = [{
            first: true,
            popped: false,
            pushed: false,
            data: {}
        }];
        const stackControl = {
            push: function (data: {[key: string]: any} = {}) {
                var frame = stack[stack.length - 1];
                stack.push({
                    first: frame.first,
                    popped: frame.popped,
                    pushed: true,
                    data
                });
            },
            pop: function (newData?: {[key: string]: any}) {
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
        var source: string;
        var async = false;
        try {
            this._instructions.forEach(function (instruction: Instruction) {
                if (instruction.series)
                    throw true;
            });
        } catch(e) {
            if(e !== true)
                throw e;
            async = true;
        }

        if (async)
            source = "__series([";
        else
            source = "try{";
        this._instructions.forEach(function (instruction: Instruction) {
            var instructionSource = instruction.generateSource(stackControl, async);
            var frame = stack[stack.length - 1];


            if (async) {
                if (frame.popped) {
                    source += "], __next)";
                } else {
                    if (!frame.first)
                        source += ",";
                    source += "function(__next){";
                }
            }

            if (frame.first)
                frame.first = false;
            if (frame.pushed)
                frame.first = true;

            source += instructionSource;
            if (!frame.pushed) {
                if (async) {
                    if (!instruction.series && !frame.data.omitcb)
                        source += "__next()";
                    source += "}";
                }
            } else if (async)
                source += "__series([";
            delete frame.data.omitcb;
            frame.pushed = false;
            frame.popped = false;
        });
        if (async)
            source += "], __next)";
        else
            source += "__next()}catch(e){__next(e)}";

        return source;
    }

    public optimize(constants: any, callback: Function) {
        var cBuffer = "";
        var async = false;
        var optimized: Instruction[] = [];
        this._instructions.forEach(function (instruction) {
            async = async || !!instruction.series;
            if (instruction instanceof Echo)
                cBuffer += instruction._data;
            else {
                if (cBuffer.length > 0) {
                    optimized.push(new Echo(cBuffer));
                    cBuffer = "";
                }
                optimized.push(instruction);
            }
        });
        if (cBuffer.length > 0)
            optimized.push(new Echo(cBuffer));
        this._instructions = optimized;

        if (async) {
            optimized = [];
            var syncStack: Instruction[] = [];
            const dumpSyncStack = function() {
                if (syncStack.length) {
                    if (syncStack.length > 1)
                        optimized.push(new Bundle(syncStack));
                    else
                        optimized.push(syncStack[0]);
                    syncStack = [];
                }
            }
            this._instructions.forEach(function (instruction) {
                if (instruction.series || instruction.usesStackControl) {
                    dumpSyncStack();
                    optimized.push(instruction);
                } else
                    syncStack.push(instruction);
            });
            dumpSyncStack();
            this._instructions = optimized;
        }

        callback();
    }

    public cancel() {
        try {
            this.cancelActive?.();
        } catch (e) {}
    }

}

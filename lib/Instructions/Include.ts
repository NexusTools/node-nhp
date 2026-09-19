/// <reference types="node" />

import {Instruction} from "../Instruction";
import path = require("path");

const extensionRegex = /\.\w+$/;
const literalStringRegex = /^"(?:[^"\\]|\\.)*"$|^'(?:[^'\\]|\\.)*'$/;

function literalStringValue(expr: string): string | undefined {
    const trimmed = expr.trim();
    if (!literalStringRegex.test(trimmed))
        return undefined;
    try {
        return new Function('"use strict";return (' + trimmed + ');')();
    } catch (e) {
        return undefined;
    }
}

export class Include implements Instruction {
    readonly async = true;
    readonly callsFunction = "__$include";
    private _source: string;
    private _root?: string;

    constructor(source: string, root?: string) {
        try {
            eval("(function(){return " + source + ";})"); // Verify it compiles
        } catch (e) {
            throw new Error("Failed to compile source `" + source + "`: " + e);
        }
        if (root)
            try {
                eval("(function(){return " + root + ";})"); // Verify it compiles
            } catch (e) {
                throw new Error("Failed to compile source `" + root + "`: " + e);
            }

        this._source = source;
        this._root = root;
    }

    /**
     * Resolve this include to an absolute filename when its source (and root, if
     * given) are plain string literals. Returns undefined for dynamic includes,
     * which can only be resolved at runtime.
     */
    resolveStaticFile(basePath: string): string | undefined {
        const file = literalStringValue(this._source);
        if (file === undefined)
            return undefined;
        var root = basePath;
        if (this._root) {
            const rootLiteral = literalStringValue(this._root);
            if (rootLiteral === undefined)
                return undefined;
            root = rootLiteral;
        }
        var filename = path.resolve(root, file);
        if (!extensionRegex.test(filename))
            filename += ".nhp";
        return filename;
    }

    generateSource(): string {
        var source = "await __$include(";
        source += this._source;
        if (this._root) {
            source += ", ";
            source += this._root;
        }
        source += ");";
        return source;
    }

}
"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Exec = void 0;
class Exec {
    constructor(source) {
        try {
            eval("(function(){" + source + "})"); // Verify it compiles
        }
        catch (e) {
            throw new Error("Failed to compile source `" + source + "`: " + e);
        }
        this._source = source;
    }
    generateSource() {
        return "try{" + this._source + "}catch(e){__$out.write(__$error(e))}";
    }
}
exports.Exec = Exec;
//# sourceMappingURL=Exec.js.map
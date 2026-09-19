"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.JSON = void 0;
class JSON {
    constructor(source) {
        this._source = source;
        try {
            eval("(function(){return " + source + ";})"); // Verify it compiles
        }
        catch (e) {
            throw new Error("Failed to compile source `" + source + "`: " + e);
        }
    }
    generateSource() {
        var source = "try{__$out.write(JSON.stringify(await (";
        source += this._source;
        source += ")))}catch(e){__$out.write(__$error(e))}";
        return source;
    }
}
exports.JSON = JSON;
//# sourceMappingURL=JSON.js.map
"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Each = void 0;
class Each {
    constructor(eachOf) {
        this.series = true;
        try {
            eval("(function(){return " + eachOf + ";})"); // Verify it compiles
        }
        catch (e) {
            throw new Error("Failed to compile eachOf `" + eachOf + "`");
        }
        this._eachOf = eachOf;
    }
    generateSource(stackControl) {
        stackControl.push();
        return "__$each(await " + this._eachOf + ", function(entry) {";
    }
}
exports.Each = Each;
//# sourceMappingURL=Each.js.map
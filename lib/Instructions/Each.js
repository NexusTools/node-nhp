"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Each = void 0;
class Each {
    constructor(eachOf) {
        this.callsFunction = "__$each";
        try {
            eval("(function(){return " + eachOf + ";})"); // Verify it compiles
        }
        catch (e) {
            throw new Error("Failed to compile eachOf `" + eachOf + "`");
        }
        this._eachOf = eachOf;
    }
    generateSource(stackControl) {
        stackControl.push({ each: true });
        return "await __$each(await (" + this._eachOf + "), async function(entry) {";
    }
}
exports.Each = Each;
//# sourceMappingURL=Each.js.map
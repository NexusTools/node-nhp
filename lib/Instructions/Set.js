"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Set = void 0;
var syntax = /^([^\s]+)\s(.+)$/;
class Set {
    constructor(input) {
        this.callsFunction = "__$set";
        var parts = input.match(syntax);
        if (!parts)
            throw new Error("Invalid <?set sytnax");
        this._what = parts[1];
        this._to = parts[2];
        try {
            eval("(function(){return " + this._to + ";})"); // Verify it compiles
        }
        catch (e) {
            throw new Error("Failed to compile source `" + this._to + "`: " + e);
        }
    }
    generateSource() {
        return "__$set(" + JSON.stringify(this._what) + ", await (" + this._to + "));";
    }
}
exports.Set = Set;
//# sourceMappingURL=Set.js.map
"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Else = void 0;
class Else {
    constructor() {
        this.usesStackControl = true;
    }
    generateSource(stackControl) {
        const frame = stackControl.pop();
        stackControl.push({ else: true });
        if ("each" in frame)
            return "}, async function() {";
        return "} else {";
    }
}
exports.Else = Else;
//# sourceMappingURL=Else.js.map
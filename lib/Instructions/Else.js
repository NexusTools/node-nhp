"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Else = void 0;
class Else {
    constructor() {
        this.usesStackControl = true;
    }
    generateSource(stackControl) {
        stackControl.pop();
        stackControl.push({ else: true });
        return "} else {";
    }
}
exports.Else = Else;
//# sourceMappingURL=Else.js.map
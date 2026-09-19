"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Partial = void 0;
/**
 * Calls a compiled partial function generated for a statically resolved include.
 */
class Partial {
    constructor(name) {
        this.name = name;
    }
    generateSource() {
        return "await __$partials[" + JSON.stringify(this.name) + "]();";
    }
}
exports.Partial = Partial;
//# sourceMappingURL=Partial.js.map
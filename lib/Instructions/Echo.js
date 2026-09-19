"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Echo = void 0;
class Echo {
    constructor(data) {
        this._data = data;
    }
    generateSource() {
        return "__$out.write(" + JSON.stringify(this._data) + ");";
    }
}
exports.Echo = Echo;
//# sourceMappingURL=Echo.js.map
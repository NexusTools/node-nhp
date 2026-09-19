"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Translate = void 0;
class Translate {
    constructor(data) {
        this.callsFunction = "__";
        this._data = data;
    }
    generateSource() {
        return "__$out.write(await __(" + JSON.stringify(this._data) + "));";
    }
}
exports.Translate = Translate;
//# sourceMappingURL=Translate.js.map
"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Done = void 0;
class Done {
    constructor() {
        this.series = true;
    }
    generateSource(stackControl) {
        stackControl.pop();
        return "};";
    }
}
exports.Done = Done;
//# sourceMappingURL=Done.js.map
"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.EndIf = void 0;
class EndIf {
    constructor() {
        this.usesStackControl = true;
    }
    generateSource(stackControl, asyncContext) {
        stackControl.pop();
        return "}}catch(e){__$out.write(__$error(e))}";
    }
}
exports.EndIf = EndIf;
//# sourceMappingURL=EndIf.js.map
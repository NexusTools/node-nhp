"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.MoustacheResolver = void 0;
class MoustacheResolver {
    constructor(key, attrib, raw) {
        this.callsFunction = "__$resolver";
        this._key = key;
        this._attrib = attrib;
        this._raw = raw;
    }
    generateSource() {
        var source = "try{__$out.write(__$string(await __$resolver(" + JSON.stringify(this._key) + ")";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        }
        else if (this._raw)
            source += ",false,true";
        source += "))}catch(e){__$out.write(__$error(e";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        }
        else if (this._raw)
            source += ",false,true";
        source += "))}";
        return source;
    }
}
exports.MoustacheResolver = MoustacheResolver;
//# sourceMappingURL=MoustacheResolver.js.map
"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.Moustache = void 0;
class Moustache {
    constructor(source, attrib, raw) {
        this.callsFunction = "__$string";
        try {
            eval("(function(){return " + source + ";})"); // Verify it compiles
        }
        catch (e) {
            throw new Error("Failed to compile source `" + source + "`: " + e);
        }
        this._source = source;
        this._attrib = attrib;
        this._raw = raw;
    }
    generateSource() {
        var source = "try{__$out.write(__$string(await " + this._source;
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
exports.Moustache = Moustache;
//# sourceMappingURL=Moustache.js.map
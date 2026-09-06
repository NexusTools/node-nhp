"use strict";
/// <reference types="node" />
Object.defineProperty(exports, "__esModule", { value: true });
class MoustacheResolver {
    constructor(key, attrib, raw) {
        this.async = true;
        this._key = key;
        this._attrib = attrib;
        this._raw = raw;
    }
    generateSource() {
        var source = "try{__resolver(" + JSON.stringify(this._key) + ", function(err, value){try{if(err){throw err;};__out.write(__string(value";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        }
        else if (this._raw)
            source += ",false,true";
        source += "));}catch(e){__out.write(__error(e";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        }
        else if (this._raw)
            source += ",false,true";
        source += "));};__next();});}catch(e){__out.write(__error(e";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        }
        else if (this._raw)
            source += ",false,true";
        source += "));__next();};";
        return source;
    }
}
exports.MoustacheResolver = MoustacheResolver;
//# sourceMappingURL=MoustacheResolver.js.map
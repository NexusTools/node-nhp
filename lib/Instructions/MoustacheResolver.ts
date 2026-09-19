/// <reference types="node" />

import {Instruction} from "../Instruction";

export class MoustacheResolver implements Instruction {
    readonly series = true;
    private _key: string;
    private _attrib: boolean;
    private _raw: boolean;

    constructor(key: string, attrib: boolean, raw: boolean) {
        this._key = key;
        this._attrib = attrib;
        this._raw = raw;
    }

    generateSource(): string {
        var source = "try{__$resolver(" + JSON.stringify(this._key) + ", function(err, value){try{if(err){throw err;};__out.write(__string(value";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        } else if (this._raw)
            source += ",false,true";
        source += "));}catch(e){__out.write(__error(e";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        } else if (this._raw)
            source += ",false,true";
        source += "));};__next();});}catch(e){__out.write(__error(e";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        } else if (this._raw)
            source += ",false,true";
        source += "));__next();};";
        return source
    }

    callsFunction?: string = "__$resolver";

}
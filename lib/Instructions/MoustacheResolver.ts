/// <reference types="node" />

import {Instruction} from "../Instruction";

export class MoustacheResolver implements Instruction {
    private _key: string;
    private _attrib: boolean;
    private _raw: boolean;

    constructor(key: string, attrib: boolean, raw: boolean) {
        this._key = key;
        this._attrib = attrib;
        this._raw = raw;
    }

    generateSource(): string {
        var source = "try{__$out.write(__$string(await __$resolver(" + JSON.stringify(this._key) + ")";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        } else if (this._raw)
            source += ",false,true";
        source += "))}catch(e){__$out.write(__$error(e";
        if (this._attrib) {
            source += ",true";
            if (this._raw)
                source += ",true";
        } else if (this._raw)
            source += ",false,true";
        source += "))}";
        return source
    }

    callsFunction?: string = "__$resolver";

}
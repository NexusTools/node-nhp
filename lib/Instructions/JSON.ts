/// <reference types="node" />

import {Instruction} from "../Instruction";

export class JSON implements Instruction {
    private _source: string;

    constructor(source: string) {
        this._source = source;
        try {
            eval("(function(){return " + source + ";})"); // Verify it compiles
        } catch (e) {
            throw new Error("Failed to compile source `" + source + "`: " + e);
        }
    }

    generateSource(): string {
        var source = "try{__$out.write(JSON.stringify(await (";
        source += this._source;
        source += ")))}catch(e){__$out.write(__$error(e))}";
        return source;
    }

}
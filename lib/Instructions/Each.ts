/// <reference types="node" />

import {Instruction,StackControl} from "../Instruction";

export class Each implements Instruction {
    readonly callsFunction = "__$each";
    private _eachOf: string;

    constructor(eachOf: string) {
        try {
            eval("(function(){return " + eachOf + ";})"); // Verify it compiles
        } catch (e) {
            throw new Error("Failed to compile eachOf `" + eachOf + "`");
        }

        this._eachOf = eachOf;
    }

    generateSource(stackControl: StackControl): string {
        stackControl.push({ each: true });
        return "await __$each(await (" + this._eachOf + "), async function(entry) {";
    }

}
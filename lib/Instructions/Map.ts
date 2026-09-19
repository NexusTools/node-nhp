/// <reference types="node" />

import {Instruction} from "../Instruction";

var short = /^([^\s]+)\s([^\s]+)\s*$/;
var syntax = /^([^\s]+)\s([^\s]+)\s(.+)$/;
export class Map implements Instruction {
    private _what: string;
    private _at: string;
    private _with: string;

    constructor(input: string) {
        var parts = input.match(syntax);
        if (!parts) {
            parts = input.match(short);
            if (!parts)
                throw new Error("Invalid <?map sytnax");
            parts[3] = "{}";
        }
        this._what = parts[1];
        this._at = parts[2];
        if ((this._at[0] === "\"" || this._at[0] === "'") && this._at[this._at.length - 1] === this._at[0])
            this._at = this._at.substring(1, this._at.length - 1);
        this._with = parts[3];

        try {
            eval("(function(){return " + this._with + ";})"); // Verify it compiles
        } catch (e) {
            throw new Error("Failed to compile with `" + this._with + "`: " + e);
        }
    }

    generateSource(): string {
        return "__$map(" + JSON.stringify(this._what) + ", " + JSON.stringify(this._at) + ", await (" + this._with + "));";
    }

    callsFunction?: string = "__$map";
    
}
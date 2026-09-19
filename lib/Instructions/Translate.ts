/// <reference types="node" />

import {Instruction} from "../Instruction";

export class Translate implements Instruction {
    private _data: string;

    constructor(data: string) {
        this._data = data;
    }

    generateSource(): string {
        return "__$out.write(await __(" + JSON.stringify(this._data) + "));";
    }

    callsFunction?: string = "__";

}
/// <reference types="node" />

import {Instruction} from "../Instruction";

/**
 * Calls a compiled partial function generated for a statically resolved include.
 */
export class Partial implements Instruction {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }

    generateSource(): string {
        return "await __$partials[" + JSON.stringify(this.name) + "]();";
    }

}

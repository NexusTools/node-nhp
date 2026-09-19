/// <reference types="node" />

import {Instruction} from "../Instruction";

export class Done implements Instruction {
    constructor() {}

    generateSource(stackControl: {push: Function, pop: Function}): string {
        stackControl.pop();
        return "});";
    }

}
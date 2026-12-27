/// <reference types="node" />

import {Instruction,StackControl} from "../Instruction";

export class Else implements Instruction {
    readonly usesStackControl = true;
    
    constructor() {}

    generateSource(stackControl: StackControl): string {
        const frame = stackControl.pop();
        stackControl.push({else:true});
        if ("each" in frame)
            return "}, async function() {";
        return "} else {";
    }

}
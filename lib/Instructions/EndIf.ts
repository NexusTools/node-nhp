/// <reference types="node" />

import {Instruction,StackControl} from "../Instruction";

export class EndIf implements Instruction {
    readonly usesStackControl = true;
    constructor() {}

    generateSource(stackControl: StackControl, asyncContext: boolean): string {
        stackControl.pop()
        return "}}catch(e){__$out.write(__$error(e))}";
    }

}
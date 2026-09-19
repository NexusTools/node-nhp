import { Instruction, StackControl } from "../Instruction";
export declare class EndIf implements Instruction {
    readonly usesStackControl = true;
    constructor();
    generateSource(stackControl: StackControl, asyncContext: boolean): string;
}

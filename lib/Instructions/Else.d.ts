import { Instruction, StackControl } from "../Instruction";
export declare class Else implements Instruction {
    readonly usesStackControl = true;
    constructor();
    generateSource(stackControl: StackControl): string;
}

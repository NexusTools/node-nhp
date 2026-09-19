import { Instruction } from "../Instruction";
export declare class ElseIf implements Instruction {
    readonly usesStackControl = true;
    private _condition;
    constructor(condition: string);
    generateSource(stackControl: {
        push: Function;
        pop: Function;
    }): string;
}

import { Instruction } from "../Instruction";
export declare class Done implements Instruction {
    readonly series = true;
    constructor();
    generateSource(stackControl: {
        push: Function;
        pop: Function;
    }): string;
}

import { Instruction } from "../Instruction";
export declare class Done implements Instruction {
    constructor();
    generateSource(stackControl: {
        push: Function;
        pop: Function;
    }): string;
}

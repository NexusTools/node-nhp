import { Instruction } from "../Instruction";
/**
 * Calls a compiled partial function generated for a statically resolved include.
 */
export declare class Partial implements Instruction {
    readonly async = true;
    readonly name: string;
    constructor(name: string);
    generateSource(): string;
}

/// <reference types="node" />

export interface StackControl {
    push(data?: Object): void;
    pop(data?: Object): Object;
}
/**
 * A single instruction in a NHP template;
 */
export interface Instruction {
    /**
     * Whether or not this instruction uses stack control.
     * This can affect optimizations.
     */
    usesStackControl?: boolean;
    /**
     * Whether or not this instruction calls a function and the name of the function if applicable.
     */
    callsFunction?: string;
    /**
     * Generate JavaScript source for this Instruction.
     * 
     * @param stackControl A object for controlling the stack of the runtime
     * @param asyncContext Whether or not the context is asyncronious
     * @returns A string containing JavaScript for this Instruction
     */
    generateSource(stackControl: StackControl, asyncContext: boolean): string;
}